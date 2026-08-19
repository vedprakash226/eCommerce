import { describe, expect, it } from "vitest";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { AuthenticatedThrottlerGuard } from "./authenticated-throttler.guard";

class TestGuard extends AuthenticatedThrottlerGuard {
  tracker(request: AuthenticatedRequest) {
    return this.getTracker(request);
  }
}

describe("AuthenticatedThrottlerGuard", () => {
  const guard = Object.create(TestGuard.prototype) as TestGuard;

  it("uses the authenticated subject so sellers behind one proxy have separate buckets", async () => {
    const first = { ip: "10.0.0.1", user: { supabaseUserId: "seller-1" } } as AuthenticatedRequest;
    const second = { ip: "10.0.0.1", user: { supabaseUserId: "seller-2" } } as AuthenticatedRequest;

    await expect(guard.tracker(first)).resolves.toBe("user:seller-1");
    await expect(guard.tracker(second)).resolves.toBe("user:seller-2");
  });

  it("falls back to the request IP for public endpoints", async () => {
    await expect(guard.tracker({ ip: "10.0.0.2" } as AuthenticatedRequest)).resolves.toBe("ip:10.0.0.2");
  });
});
