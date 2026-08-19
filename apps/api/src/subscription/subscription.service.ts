import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { subscriptionCheckoutSchema } from "@ecommerce/shared";
import type { SubscriptionPlan } from "@ecommerce/db";
import { Interval } from "@nestjs/schedule";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { AuthenticatedUser } from "../auth/auth.types";
import { fromMinorUnits } from "../analytics/money";
import { PrismaService } from "../common/prisma.service";
import { SellerContextService } from "../common/seller-context.service";

type RazorpaySubscriptionEntity = {
  id?: string; status?: string; current_start?: number | null; current_end?: number | null; ended_at?: number | null; has_scheduled_changes?: boolean;
};
type RazorpayPlanEntity = { item?: { amount?: number; currency?: string } };
type PlanCatalog = { monthly: { amount: string; currency: string }; annual: { amount: string; currency: string } } | null;

@Injectable()
export class SubscriptionService {
  private readonly logger = new Logger(SubscriptionService.name);
  private planCatalogCache?: { expiresAt: number; value: PlanCatalog };

  constructor(private readonly prisma: PrismaService, private readonly context: SellerContextService, private readonly config: ConfigService) {}

  async get(user: AuthenticatedUser) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    let subscription = await this.prisma.subscription.findUnique({ where: { sellerProfileId } });
    if (!subscription) throw new NotFoundException("Subscription not found");
    if (subscription.status === "TRIALING" && subscription.trialEndsAt && subscription.trialEndsAt <= new Date()) {
      subscription = await this.prisma.subscription.update({ where: { id: subscription.id }, data: { status: "EXPIRED" } });
    }
    return { ...subscription, planCatalog: await this.getPlanCatalog() };
  }

  async checkout(user: AuthenticatedUser, input: unknown) {
    const { plan } = subscriptionCheckoutSchema.parse(input);
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const keyId = this.requiredConfig("RAZORPAY_KEY_ID");
    const planId = this.requiredConfig(plan === "MONTHLY" ? "RAZORPAY_MONTHLY_PLAN_ID" : "RAZORPAY_ANNUAL_PLAN_ID");
    const preparation = await this.prepareCheckout(sellerProfileId, plan);
    if (preparation.kind === "existing") {
      const existing = await this.razorpayRequest(`/subscriptions/${encodeURIComponent(preparation.subscriptionId)}`, { method: "GET" }) as { short_url?: string };
      return { keyId, subscriptionId: preparation.subscriptionId, shortUrl: existing.short_url ?? null, plan: preparation.plan };
    }
    if (preparation.kind === "pending") {
      return this.reconcileCheckout(sellerProfileId, preparation.operationId, preparation.plan, preparation.requestedAt, keyId);
    }
    try {
      const response = await this.razorpayRequest("/subscriptions", {
        method: "POST",
        body: JSON.stringify({ plan_id: planId, total_count: plan === "MONTHLY" ? 60 : 10, customer_notify: true, notes: { sellerProfileId, checkoutOperationId: preparation.operationId } })
      });
      const entity = response as { id?: string; short_url?: string };
      if (!entity.id) throw new ServiceUnavailableException("Razorpay returned an invalid subscription");
      return this.finalizeCheckout(sellerProfileId, preparation.operationId, plan, entity.id, entity.short_url ?? null, keyId);
    } catch (error) {
      await this.prisma.subscription.updateMany({
        where: { sellerProfileId, checkoutOperationId: preparation.operationId },
        data: { checkoutOperationStatus: "UNKNOWN" }
      });
      throw error;
    }
  }

  @Interval(60_000)
  async reconcilePendingCheckout() {
    const pending = await this.prisma.subscription.findFirst({
      where: { checkoutOperationStatus: { in: ["PENDING", "UNKNOWN"] }, checkoutOperationId: { not: null }, checkoutRequestedPlan: { not: null }, checkoutRequestedAt: { not: null } },
      orderBy: { checkoutRequestedAt: "asc" }
    });
    if (!pending?.checkoutOperationId || !pending.checkoutRequestedPlan || !pending.checkoutRequestedAt) return;
    try {
      await this.reconcileCheckout(pending.sellerProfileId, pending.checkoutOperationId, pending.checkoutRequestedPlan, pending.checkoutRequestedAt, this.requiredConfig("RAZORPAY_KEY_ID"));
    } catch (error) {
      this.logger.warn(JSON.stringify({ event: "billing.checkout_reconciliation_pending", sellerProfileId: pending.sellerProfileId, error: error instanceof Error ? error.name : "UnknownError" }));
    }
  }

  private async prepareCheckout(sellerProfileId: string, plan: "MONTHLY" | "ANNUAL") {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`subscription-checkout:${sellerProfileId}`}))`;
      const current = await transaction.subscription.findUnique({ where: { sellerProfileId } });
      if (!current) throw new NotFoundException("Subscription not found");
      if (current.externalSubscriptionId && !["CANCELLED", "EXPIRED"].includes(current.status)) {
        return { kind: "existing" as const, subscriptionId: current.externalSubscriptionId, plan: current.plan };
      }
      if (current.checkoutOperationId && current.checkoutRequestedPlan && current.checkoutRequestedAt && ["PENDING", "UNKNOWN"].includes(current.checkoutOperationStatus ?? "")) {
        return { kind: "pending" as const, operationId: current.checkoutOperationId, plan: current.checkoutRequestedPlan, requestedAt: current.checkoutRequestedAt };
      }
      const operationId = randomUUID();
      const requestedAt = new Date();
      await transaction.subscription.update({
        where: { sellerProfileId },
        data: { checkoutOperationId: operationId, checkoutOperationStatus: "PENDING", checkoutRequestedPlan: plan, checkoutRequestedAt: requestedAt }
      });
      return { kind: "create" as const, operationId, plan, requestedAt };
    });
  }

  private async reconcileCheckout(sellerProfileId: string, operationId: string, plan: SubscriptionPlan, requestedAt: Date, keyId: string) {
    const planId = this.requiredConfig(plan === "MONTHLY" ? "RAZORPAY_MONTHLY_PLAN_ID" : "RAZORPAY_ANNUAL_PLAN_ID");
    let match: { id?: string; short_url?: string; notes?: Record<string, unknown> } | undefined;
    let exhausted = false;
    const from = Math.max(0, Math.floor(requestedAt.getTime() / 1000) - 300);
    const to = Math.floor(Date.now() / 1000) + 300;
    for (let skip = 0; skip < 10_000; skip += 100) {
      const query = new URLSearchParams({ plan_id: planId, count: "100", skip: String(skip), from: String(from), to: String(to) });
      const response = await this.razorpayRequest(`/subscriptions?${query.toString()}`, { method: "GET" }) as {
        items?: Array<{ id?: string; short_url?: string; notes?: Record<string, unknown> }>;
      };
      const items = response.items ?? [];
      match = items.find((item) => item.notes?.checkoutOperationId === operationId);
      if (match || items.length < 100) { exhausted = items.length < 100; break; }
    }
    if (match?.id) return this.finalizeCheckout(sellerProfileId, operationId, plan, match.id, match.short_url ?? null, keyId);

    if (exhausted && requestedAt <= new Date(Date.now() - 15 * 60 * 1000)) {
      await this.prisma.subscription.updateMany({
        where: { sellerProfileId, checkoutOperationId: operationId, externalSubscriptionId: null },
        data: { checkoutOperationId: null, checkoutOperationStatus: "FAILED", checkoutRequestedPlan: null, checkoutRequestedAt: null }
      });
      throw new ServiceUnavailableException("The previous checkout could not be confirmed. Try again.");
    }
    throw new ServiceUnavailableException("Checkout is still being confirmed. Try again in a few minutes.");
  }

  private async finalizeCheckout(sellerProfileId: string, operationId: string, plan: SubscriptionPlan, subscriptionId: string, shortUrl: string | null, keyId: string) {
    const finalized = await this.prisma.subscription.updateMany({
      where: { sellerProfileId, checkoutOperationId: operationId },
      data: { plan, provider: "razorpay", externalSubscriptionId: subscriptionId, cancelAtPeriodEnd: false, cancelledAt: null, checkoutOperationStatus: "SUCCEEDED" }
    });
    if (finalized.count !== 1) {
      const current = await this.prisma.subscription.findUnique({ where: { sellerProfileId } });
      if (current?.externalSubscriptionId !== subscriptionId) throw new ServiceUnavailableException("Checkout could not be finalized");
    }
    return { keyId, subscriptionId, shortUrl, plan };
  }

  async cancel(user: AuthenticatedUser) {
    const sellerProfileId = this.context.requireSellerProfileId(user);
    const subscription = await this.prisma.subscription.findUnique({ where: { sellerProfileId } });
    if (!subscription?.externalSubscriptionId) throw new BadRequestException("No Razorpay subscription can be cancelled");
    await this.prisma.subscription.update({ where: { id: subscription.id }, data: { cancelAtPeriodEnd: true } });
    await this.razorpayRequest(`/subscriptions/${encodeURIComponent(subscription.externalSubscriptionId)}/cancel`, {
      method: "POST", body: JSON.stringify({ cancel_at_cycle_end: true })
    });
    return this.prisma.subscription.findUniqueOrThrow({ where: { id: subscription.id } });
  }

  @Interval(60_000)
  async reconcileStaleEntitlement() {
    const stale = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const nearPeriodEnd = new Date(Date.now() + 60 * 60 * 1000);
    const staleLock = new Date(Date.now() - 10 * 60 * 1000);
    const scanBefore = new Date();
    const processedIds: string[] = [];
    for (let index = 0; index < 10; index += 1) {
      const subscription = await this.prisma.subscription.findFirst({
        where: {
          id: { notIn: processedIds },
          externalSubscriptionId: { not: null },
          AND: [
            { OR: [{ reconciliationLockedAt: null }, { reconciliationLockedAt: { lt: staleLock } }] },
            { OR: [{ providerUpdatedAt: null }, { providerUpdatedAt: { lt: scanBefore } }] },
            { OR: [
              { status: "PAST_DUE" },
              { cancelAtPeriodEnd: true },
              { status: "ACTIVE", OR: [{ providerUpdatedAt: null }, { providerUpdatedAt: { lt: stale } }, { currentPeriodEnd: { lte: nearPeriodEnd } }] }
            ] }
          ]
        },
        orderBy: { providerUpdatedAt: "asc" }
      });
      if (!subscription?.externalSubscriptionId) return;
      processedIds.push(subscription.id);
      const lockedAt = new Date();
      const claim = await this.prisma.subscription.updateMany({
        where: { id: subscription.id, OR: [{ reconciliationLockedAt: null }, { reconciliationLockedAt: { lt: staleLock } }] },
        data: { reconciliationLockedAt: lockedAt }
      });
      if (claim.count !== 1) continue;
      try {
        const entity = await this.razorpayRequest(`/subscriptions/${encodeURIComponent(subscription.externalSubscriptionId)}`, { method: "GET" }) as RazorpaySubscriptionEntity;
        await this.applyProviderEntity(subscription.id, entity, new Date());
        if (subscription.cancelAtPeriodEnd && entity.status !== "cancelled" && !entity.has_scheduled_changes) {
          await this.razorpayRequest(`/subscriptions/${encodeURIComponent(subscription.externalSubscriptionId)}/cancel`, {
            method: "POST", body: JSON.stringify({ cancel_at_cycle_end: true })
          });
        }
      } catch (error) {
        this.logger.warn(JSON.stringify({ event: "billing.entitlement_reconciliation_failed", subscriptionId: subscription.id, error: error instanceof Error ? error.name : "UnknownError" }));
      } finally {
        await this.prisma.subscription.updateMany({ where: { id: subscription.id, reconciliationLockedAt: lockedAt }, data: { reconciliationLockedAt: null } });
      }
    }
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
    const eventTime = new Date((event.created_at ?? Math.floor(Date.now() / 1000)) * 1000);
    const mappedStatus = this.mapStatus(entity.status);
    const applied = await this.prisma.$transaction(async (transaction) => {
      const subscription = mappedStatus
        ? await transaction.subscription.findUnique({ where: { externalSubscriptionId: entity.id } })
        : null;
      if (mappedStatus && !subscription) {
        throw new ServiceUnavailableException("Webhook subscription is not linked yet; retry later");
      }
      const claim = await transaction.billingWebhookEvent.createMany({
        data: { providerEventId, eventType: event.event!, payloadHash: hash },
        skipDuplicates: true
      });
      if (claim.count !== 1) return false;
      if (subscription && mappedStatus) {
        const equalTimestampStatuses = mappedStatus === "PAST_DUE"
          ? ["ACTIVE" as const]
          : mappedStatus === "CANCELLED"
            ? ["ACTIVE" as const, "PAST_DUE" as const]
            : mappedStatus === "EXPIRED"
              ? ["ACTIVE" as const, "PAST_DUE" as const, "CANCELLED" as const]
              : [];
        await transaction.subscription.updateMany({
          where: {
            id: subscription.id,
            OR: [
              { providerUpdatedAt: null },
              { providerUpdatedAt: { lt: eventTime } },
              ...(equalTimestampStatuses.length ? [{ providerUpdatedAt: eventTime, status: { in: equalTimestampStatuses } }] : [])
            ]
          },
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
    if (status === "pending" || status === "halted" || status === "paused") return "PAST_DUE" as const;
    if (status === "cancelled") return "CANCELLED" as const;
    if (status === "expired" || status === "completed") return "EXPIRED" as const;
    return null;
  }

  private async applyProviderEntity(subscriptionId: string, entity: RazorpaySubscriptionEntity, providerUpdatedAt: Date) {
    const status = this.mapStatus(entity.status);
    if (!status) throw new ServiceUnavailableException("Razorpay returned an unsupported subscription status");
    return this.prisma.subscription.update({
      where: { id: subscriptionId },
      data: {
        status,
        providerUpdatedAt,
        currentPeriodStart: entity.current_start ? new Date(entity.current_start * 1000) : undefined,
        currentPeriodEnd: entity.current_end ? new Date(entity.current_end * 1000) : undefined,
        cancelledAt: entity.ended_at ? new Date(entity.ended_at * 1000) : undefined,
        ...(entity.status === "cancelled" ? { cancelAtPeriodEnd: false } : {})
      }
    });
  }

  private async getPlanCatalog() {
    if (this.planCatalogCache && this.planCatalogCache.expiresAt > Date.now()) return this.planCatalogCache.value;
    const value = await this.fetchPlanCatalog();
    this.planCatalogCache = { value, expiresAt: Date.now() + 5 * 60 * 1000 };
    return value;
  }

  private async fetchPlanCatalog(): Promise<PlanCatalog> {
    const monthlyPlanId = this.config.get<string>("RAZORPAY_MONTHLY_PLAN_ID");
    const annualPlanId = this.config.get<string>("RAZORPAY_ANNUAL_PLAN_ID");
    if (!monthlyPlanId || !annualPlanId || !this.config.get<string>("RAZORPAY_KEY_ID") || !this.config.get<string>("RAZORPAY_KEY_SECRET")) return null;
    try {
      const [monthly, annual] = await Promise.all([
        this.razorpayRequest(`/plans/${encodeURIComponent(monthlyPlanId)}`, { method: "GET" }) as Promise<RazorpayPlanEntity>,
        this.razorpayRequest(`/plans/${encodeURIComponent(annualPlanId)}`, { method: "GET" }) as Promise<RazorpayPlanEntity>
      ]);
      const normalize = (plan: RazorpayPlanEntity) => {
        const amount = plan.item?.amount;
        const currency = plan.item?.currency?.toUpperCase();
        return Number.isInteger(amount) && amount! > 0 && /^[A-Z]{3}$/.test(currency ?? "")
          ? { amount: fromMinorUnits(BigInt(amount!)), currency: currency! }
          : null;
      };
      const normalizedMonthly = normalize(monthly);
      const normalizedAnnual = normalize(annual);
      return normalizedMonthly && normalizedAnnual ? { monthly: normalizedMonthly, annual: normalizedAnnual } : null;
    } catch (error) {
      this.logger.warn(JSON.stringify({ event: "billing.plan_catalog_unavailable", error: error instanceof Error ? error.name : "UnknownError" }));
      return null;
    }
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
