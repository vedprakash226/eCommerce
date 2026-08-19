import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { subscriptionCheckoutSchema } from "@ecommerce/shared";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

type RazorpaySubscriptionEntity = {
  id?: string; status?: string; current_start?: number | null; current_end?: number | null; ended_at?: number | null;
};

@Injectable()
export class SubscriptionService {
  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService, private readonly config: ConfigService) {}

  async get(user: AuthenticatedUser) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const subscription = await this.prisma.subscription.findUnique({ where: { sellerProfileId } });
    if (!subscription) throw new NotFoundException("Subscription not found");
    if (subscription.status === "TRIALING" && subscription.trialEndsAt && subscription.trialEndsAt <= new Date()) {
      return this.prisma.subscription.update({ where: { id: subscription.id }, data: { status: "EXPIRED" } });
    }
    return subscription;
  }

  async checkout(user: AuthenticatedUser, input: unknown) {
    const { plan } = subscriptionCheckoutSchema.parse(input);
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const keyId = this.requiredConfig("RAZORPAY_KEY_ID");
    const planId = this.requiredConfig(plan === "MONTHLY" ? "RAZORPAY_MONTHLY_PLAN_ID" : "RAZORPAY_ANNUAL_PLAN_ID");
    let createdSubscriptionId: string | undefined;
    try {
      return await this.prisma.$transaction(async (transaction) => {
        await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`subscription-checkout:${sellerProfileId}`}))`;
        const current = await transaction.subscription.findUnique({ where: { sellerProfileId } });
        if (!current) throw new NotFoundException("Subscription not found");
        if (current.externalSubscriptionId && !["CANCELLED", "EXPIRED"].includes(current.status)) {
          const existing = await this.razorpayRequest(`/subscriptions/${encodeURIComponent(current.externalSubscriptionId)}`, { method: "GET" }) as { short_url?: string };
          return { keyId, subscriptionId: current.externalSubscriptionId, shortUrl: existing.short_url ?? null, plan: current.plan };
        }

        const response = await this.razorpayRequest("/subscriptions", {
          method: "POST",
          body: JSON.stringify({ plan_id: planId, total_count: plan === "MONTHLY" ? 60 : 10, customer_notify: 1, notes: { sellerProfileId } })
        });
        const entity = response as { id?: string; short_url?: string };
        if (!entity.id) throw new ServiceUnavailableException("Razorpay returned an invalid subscription");
        createdSubscriptionId = entity.id;
        await transaction.subscription.update({
          where: { sellerProfileId },
          data: { plan, provider: "razorpay", externalSubscriptionId: entity.id, cancelAtPeriodEnd: false, cancelledAt: null }
        });
        return { keyId, subscriptionId: entity.id, shortUrl: entity.short_url ?? null, plan };
      }, { maxWait: 5_000, timeout: 25_000 });
    } catch (error) {
      if (createdSubscriptionId) {
        try {
          await this.razorpayRequest(`/subscriptions/${encodeURIComponent(createdSubscriptionId)}/cancel`, {
            method: "POST",
            body: JSON.stringify({ cancel_at_cycle_end: 0 })
          });
        } catch {
          // The original error is more actionable; provider reconciliation can use the sellerProfileId note.
        }
      }
      throw error;
    }
  }

  async cancel(user: AuthenticatedUser) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const subscription = await this.prisma.subscription.findUnique({ where: { sellerProfileId } });
    if (!subscription?.externalSubscriptionId) throw new BadRequestException("No Razorpay subscription can be cancelled");
    await this.razorpayRequest(`/subscriptions/${encodeURIComponent(subscription.externalSubscriptionId)}/cancel`, {
      method: "POST", body: JSON.stringify({ cancel_at_cycle_end: 1 })
    });
    return this.prisma.subscription.update({ where: { id: subscription.id }, data: { cancelAtPeriodEnd: true } });
  }

  async processWebhook(rawBody: Buffer, signature: string | undefined, eventId?: string) {
    const secret = this.requiredConfig("RAZORPAY_WEBHOOK_SECRET");
    if (!signature || !verifyRazorpaySignature(rawBody, signature, secret)) throw new BadRequestException("Webhook signature is invalid");
    const hash = createHash("sha256").update(rawBody).digest("hex");
    const providerEventId = eventId || hash;
    let event: { event?: string; created_at?: number; payload?: { subscription?: { entity?: RazorpaySubscriptionEntity } } };
    try { event = JSON.parse(rawBody.toString("utf8")) as typeof event; } catch { throw new BadRequestException("Webhook body is invalid"); }
    const entity = event.payload?.subscription?.entity;
    if (!event.event || !entity?.id) throw new BadRequestException("Webhook subscription payload is incomplete");
    const subscription = await this.prisma.subscription.findUnique({ where: { externalSubscriptionId: entity.id } });
    const eventTime = new Date((event.created_at ?? Math.floor(Date.now() / 1000)) * 1000);
    const mappedStatus = this.mapStatus(entity.status);
    const applied = await this.prisma.$transaction(async (transaction) => {
      const claim = await transaction.billingWebhookEvent.createMany({
        data: { providerEventId, eventType: event.event!, payloadHash: hash },
        skipDuplicates: true
      });
      if (claim.count !== 1) return false;
      if (subscription && mappedStatus && (!subscription.providerUpdatedAt || eventTime > subscription.providerUpdatedAt)) {
        await transaction.subscription.update({
          where: { id: subscription.id },
          data: {
            status: mappedStatus, providerUpdatedAt: eventTime,
            currentPeriodStart: entity.current_start ? new Date(entity.current_start * 1000) : undefined,
            currentPeriodEnd: entity.current_end ? new Date(entity.current_end * 1000) : undefined,
            cancelledAt: entity.ended_at ? new Date(entity.ended_at * 1000) : undefined,
            ...(entity.status === "cancelled" ? { cancelAtPeriodEnd: false } : {})
          }
        });
      }
      return true;
    });
    return { received: true, duplicate: !applied };
  }

  private mapStatus(status?: string) {
    if (status === "active") return "ACTIVE" as const;
    if (status === "pending" || status === "halted") return "PAST_DUE" as const;
    if (status === "cancelled") return "CANCELLED" as const;
    if (status === "expired" || status === "completed") return "EXPIRED" as const;
    return null;
  }

  private async razorpayRequest(path: string, init: RequestInit) {
    const authorization = Buffer.from(`${this.requiredConfig("RAZORPAY_KEY_ID")}:${this.requiredConfig("RAZORPAY_KEY_SECRET")}`).toString("base64");
    const response = await fetch(`https://api.razorpay.com/v1${path}`, { ...init, headers: { authorization: `Basic ${authorization}`, "content-type": "application/json" }, signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new ServiceUnavailableException("Razorpay request failed");
    return response.json() as Promise<unknown>;
  }

  private requiredConfig(key: string) {
    const value = this.config.get<string>(key);
    if (!value) throw new ServiceUnavailableException("SaaS billing is not configured");
    return value;
  }
}

export function verifyRazorpaySignature(rawBody: Buffer, signature: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const expectedBuffer = Buffer.from(expected, "utf8");
  const receivedBuffer = Buffer.from(signature, "utf8");
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
}
