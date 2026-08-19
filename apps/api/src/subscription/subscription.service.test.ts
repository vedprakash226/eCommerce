import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { SubscriptionService, verifyRazorpaySignature } from "./subscription.service";

describe("Razorpay webhook verification", () => {
  it("verifies the exact raw body and rejects tampering", () => {
    const raw = Buffer.from('{"event":"subscription.activated"}');
    const signature = createHmac("sha256", "secret").update(raw).digest("hex");
    expect(verifyRazorpaySignature(raw, signature, "secret")).toBe(true);
    expect(verifyRazorpaySignature(Buffer.from(`${raw.toString()} `), signature, "secret")).toBe(false);
  });
});

describe("SubscriptionService webhooks", () => {
  const rawBody = Buffer.from(JSON.stringify({
    event: "subscription.activated",
    created_at: 1_787_097_600,
    payload: { subscription: { entity: { id: "sub-provider-1", status: "active", current_end: 1_789_776_000 } } }
  }));
  const signature = createHmac("sha256", "secret").update(rawBody).digest("hex");

  function serviceWith(transaction: Record<string, unknown>) {
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) => callback(transaction))
    };
    const service = new SubscriptionService(prisma as never, {} as never, { get: vi.fn().mockReturnValue("secret") } as never);
    return { prisma, service };
  }

  it("leaves an early activation unclaimed so the provider can retry it", async () => {
    const transaction = {
      subscription: { findUnique: vi.fn().mockResolvedValue(null) },
      billingWebhookEvent: { createMany: vi.fn() }
    };
    const { service } = serviceWith(transaction);

    await expect(service.processWebhook(rawBody, signature, "event-early")).rejects.toMatchObject({ status: 503 });
    expect(transaction.billingWebhookEvent.createMany).not.toHaveBeenCalled();
  });

  it("uses a conditional update so an older concurrent event cannot overwrite newer state", async () => {
    const transaction = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({ id: "subscription-1" }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 })
      },
      billingWebhookEvent: { createMany: vi.fn().mockResolvedValue({ count: 1 }) }
    };
    const { service } = serviceWith(transaction);

    await expect(service.processWebhook(rawBody, signature, "event-new")).resolves.toEqual({ received: true, duplicate: false });
    expect(transaction.subscription.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: "subscription-1",
        OR: [
          { providerUpdatedAt: null },
          { providerUpdatedAt: { lt: new Date(1_787_097_600_000) } }
        ]
      }
    }));
  });

  it("does not apply duplicate provider events", async () => {
    const transaction = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({ id: "subscription-1" }),
        updateMany: vi.fn()
      },
      billingWebhookEvent: { createMany: vi.fn().mockResolvedValue({ count: 0 }) }
    };
    const { service } = serviceWith(transaction);

    await expect(service.processWebhook(rawBody, signature, "event-duplicate")).resolves.toEqual({ received: true, duplicate: true });
    expect(transaction.subscription.updateMany).not.toHaveBeenCalled();
  });

  it("treats a paused provider subscription as non-entitled", async () => {
    const pausedBody = Buffer.from(JSON.stringify({
      event: "subscription.paused",
      created_at: 1_787_097_600,
      payload: { subscription: { entity: { id: "sub-provider-1", status: "paused" } } }
    }));
    const pausedSignature = createHmac("sha256", "secret").update(pausedBody).digest("hex");
    const transaction = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({ id: "subscription-1" }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 })
      },
      billingWebhookEvent: { createMany: vi.fn().mockResolvedValue({ count: 1 }) }
    };
    const { service } = serviceWith(transaction);

    await service.processWebhook(pausedBody, pausedSignature, "event-paused");

    expect(transaction.subscription.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: expect.arrayContaining([{ providerUpdatedAt: new Date(1_787_097_600_000), status: { in: ["ACTIVE"] } }])
      }),
      data: expect.objectContaining({ status: "PAST_DUE" })
    }));
  });
});

describe("SubscriptionService checkout idempotency", () => {
  function configuredService(current: Record<string, unknown>) {
    const transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      subscription: { findUnique: vi.fn().mockResolvedValue(current), update: vi.fn().mockResolvedValue({}) }
    };
    const prisma = {
      $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) => callback(transaction)),
      subscription: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue(current),
        findUnique: vi.fn().mockResolvedValue(current),
        findUniqueOrThrow: vi.fn().mockResolvedValue(current)
      }
    };
    const context = { requireSellerProfileId: vi.fn().mockReturnValue("seller-1") };
    const config = { get: vi.fn((key: string) => ({ RAZORPAY_KEY_ID: "key", RAZORPAY_KEY_SECRET: "secret", RAZORPAY_MONTHLY_PLAN_ID: "plan-monthly", RAZORPAY_ANNUAL_PLAN_ID: "plan-annual" })[key]) };
    return { prisma, service: new SubscriptionService(prisma as never, context as never, config as never) };
  }

  it("persists an unknown outcome instead of creating another provider subscription", async () => {
    const { prisma, service } = configuredService({ status: "TRIALING", externalSubscriptionId: null });
    vi.spyOn(service as never, "razorpayRequest").mockRejectedValue(new Error("timeout"));

    await expect(service.checkout({} as never, { plan: "MONTHLY" })).rejects.toThrow("timeout");
    expect(prisma.subscription.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { checkoutOperationStatus: "UNKNOWN" } }));
  });

  it("uses the provider boolean contract when creating a subscription", async () => {
    const { service } = configuredService({ status: "TRIALING", externalSubscriptionId: null });
    const request = vi.spyOn(service as never, "razorpayRequest").mockResolvedValue({ id: "sub-1", short_url: "https://rzp.example/checkout" });

    await service.checkout({} as never, { plan: "MONTHLY" });

    const createCall = request.mock.calls.find(([path]) => path === "/subscriptions")!;
    expect(JSON.parse(String((createCall[1] as RequestInit).body))).toMatchObject({ customer_notify: true });
  });

  it("reconciles a pending operation by its provider note without another create", async () => {
    const requestedAt = new Date();
    const { prisma, service } = configuredService({
      status: "TRIALING", externalSubscriptionId: null, checkoutOperationId: "operation-1",
      checkoutOperationStatus: "UNKNOWN", checkoutRequestedPlan: "MONTHLY", checkoutRequestedAt: requestedAt
    });
    const request = vi.spyOn(service as never, "razorpayRequest").mockResolvedValue({
      items: [{ id: "sub-1", short_url: "https://rzp.example/checkout", notes: { checkoutOperationId: "operation-1" } }]
    });

    await expect(service.checkout({} as never, { plan: "MONTHLY" })).resolves.toEqual({
      keyId: "key", subscriptionId: "sub-1", shortUrl: "https://rzp.example/checkout", plan: "MONTHLY"
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]![0]).toContain("/subscriptions?plan_id=");
    expect(prisma.subscription.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ externalSubscriptionId: "sub-1", checkoutOperationStatus: "SUCCEEDED" }) }));
  });

  it("paginates the provider search before deciding a pending checkout is absent", async () => {
    const requestedAt = new Date();
    const { service } = configuredService({
      status: "TRIALING", externalSubscriptionId: null, checkoutOperationId: "operation-1",
      checkoutOperationStatus: "UNKNOWN", checkoutRequestedPlan: "MONTHLY", checkoutRequestedAt: requestedAt
    });
    const request = vi.spyOn(service as never, "razorpayRequest")
      .mockResolvedValueOnce({ items: Array.from({ length: 100 }, (_, index) => ({ id: `other-${index}`, notes: {} })) })
      .mockResolvedValueOnce({ items: [{ id: "sub-1", notes: { checkoutOperationId: "operation-1" } }] });

    await expect(service.checkout({} as never, { plan: "MONTHLY" })).resolves.toMatchObject({ subscriptionId: "sub-1" });

    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]![0]).toContain("skip=100");
  });

  it("persists cancellation intent and sends a boolean cycle-end flag", async () => {
    const current = { id: "subscription-1", status: "ACTIVE", externalSubscriptionId: "sub-provider-1" };
    const { prisma, service } = configuredService(current);
    const request = vi.spyOn(service as never, "razorpayRequest").mockResolvedValue({});

    await service.cancel({} as never);

    expect(prisma.subscription.update).toHaveBeenCalledWith({
      where: { id: "subscription-1" },
      data: { cancelAtPeriodEnd: true }
    });
    expect(request).toHaveBeenCalledWith("/subscriptions/sub-provider-1/cancel", {
      method: "POST",
      body: JSON.stringify({ cancel_at_cycle_end: true })
    });
  });

  it("returns exact provider-owned plan prices for checkout disclosure", async () => {
    const { service } = configuredService({ id: "subscription-1", status: "TRIALING", trialEndsAt: new Date(Date.now() + 60_000) });
    vi.spyOn(service as never, "razorpayRequest")
      .mockResolvedValueOnce({ item: { amount: 49900, currency: "INR" } })
      .mockResolvedValueOnce({ item: { amount: 499900, currency: "INR" } });

    await expect(service.get({} as never)).resolves.toMatchObject({
      planCatalog: {
        monthly: { amount: "499.00", currency: "INR" },
        annual: { amount: "4999.00", currency: "INR" }
      }
    });
  });
});

describe("SubscriptionService entitlement reconciliation", () => {
  it("claims and reconciles multiple subscriptions in one scheduled batch", async () => {
    const candidates = [
      { id: "subscription-1", externalSubscriptionId: "provider-1", cancelAtPeriodEnd: false },
      { id: "subscription-2", externalSubscriptionId: "provider-2", cancelAtPeriodEnd: false }
    ];
    const prisma = {
      subscription: {
        findFirst: vi.fn().mockResolvedValueOnce(candidates[0]).mockResolvedValueOnce(candidates[1]).mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({})
      }
    };
    const config = { get: vi.fn((key: string) => ({ RAZORPAY_KEY_ID: "key", RAZORPAY_KEY_SECRET: "secret" })[key]) };
    const service = new SubscriptionService(prisma as never, {} as never, config as never);
    const request = vi.spyOn(service as never, "razorpayRequest").mockResolvedValue({ status: "active", current_end: 1_900_000_000 });

    await service.reconcileStaleEntitlement();

    expect(request).toHaveBeenCalledTimes(2);
    expect(prisma.subscription.update).toHaveBeenCalledTimes(2);
    expect(prisma.subscription.updateMany.mock.calls.filter(([call]) => call.data.reconciliationLockedAt instanceof Date)).toHaveLength(2);
  });

  it("retries a persisted cancellation intent during reconciliation", async () => {
    const candidate = { id: "subscription-1", externalSubscriptionId: "provider-1", cancelAtPeriodEnd: true };
    const prisma = {
      subscription: {
        findFirst: vi.fn().mockResolvedValueOnce(candidate).mockResolvedValue(null),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({})
      }
    };
    const config = { get: vi.fn((key: string) => ({ RAZORPAY_KEY_ID: "key", RAZORPAY_KEY_SECRET: "secret" })[key]) };
    const service = new SubscriptionService(prisma as never, {} as never, config as never);
    const request = vi.spyOn(service as never, "razorpayRequest")
      .mockResolvedValueOnce({ status: "active", current_end: 1_900_000_000, has_scheduled_changes: false })
      .mockResolvedValueOnce({});

    await service.reconcileStaleEntitlement();

    expect(request).toHaveBeenLastCalledWith("/subscriptions/provider-1/cancel", {
      method: "POST",
      body: JSON.stringify({ cancel_at_cycle_end: true })
    });
  });
});
