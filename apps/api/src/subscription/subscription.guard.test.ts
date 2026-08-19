import { describe, expect, it, vi } from "vitest";
import { SubscriptionGuard } from "./subscription.guard";

function requestContext() {
  return {
    getHandler: vi.fn(),
    getClass: vi.fn(),
    switchToHttp: () => ({ getRequest: () => ({ user: { sellerProfileId: "seller-1" } }) })
  } as never;
}

describe("SubscriptionGuard", () => {
  const reflector = { getAllAndOverride: vi.fn().mockReturnValue(true) };

  it("rejects an ACTIVE subscription whose paid period is stale", async () => {
    const prisma = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({
          id: "subscription-1",
          status: "ACTIVE",
          currentPeriodEnd: new Date(Date.now() - 25 * 60 * 60 * 1000)
        })
      }
    };
    const guard = new SubscriptionGuard(prisma as never, reflector as never);

    await expect(guard.canActivate(requestContext())).rejects.toMatchObject({ status: 402 });
  });

  it("accepts an ACTIVE subscription whose paid period is current", async () => {
    const prisma = {
      subscription: {
        findUnique: vi.fn().mockResolvedValue({
          id: "subscription-1",
          status: "ACTIVE",
          currentPeriodEnd: new Date(Date.now() + 60 * 60 * 1000)
        })
      }
    };
    const guard = new SubscriptionGuard(prisma as never, reflector as never);

    await expect(guard.canActivate(requestContext())).resolves.toBe(true);
  });
});
