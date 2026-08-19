import { describe, expect, it, vi } from "vitest";
import { IpAbuseGuard } from "./ip-abuse.guard";

describe("IpAbuseGuard", () => {
  it("limits unauthenticated floods before JWT verification", () => {
    const guard = new IpAbuseGuard();
    const context = { switchToHttp: () => ({ getRequest: () => ({ ip: "203.0.113.10" }) }) } as never;
    for (let request = 0; request < 10_000; request += 1) expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrowError(/Too Many Requests/i);
  });

  it("starts a new window after expiry", () => {
    vi.useFakeTimers();
    const guard = new IpAbuseGuard();
    const context = { switchToHttp: () => ({ getRequest: () => ({ ip: "203.0.113.11" }) }) } as never;
    expect(guard.canActivate(context)).toBe(true);
    vi.advanceTimersByTime(60_001);
    expect(guard.canActivate(context)).toBe(true);
    vi.useRealTimers();
  });
});
