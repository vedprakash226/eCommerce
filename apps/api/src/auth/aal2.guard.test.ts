import { ForbiddenException, UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Aal2Guard } from "./aal2.guard";

function context(level: "aal1" | "aal2", accessToken: string | null = "access-token") {
  const request = { user: { assuranceLevel: level }, accessToken: accessToken ?? undefined };
  return { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => ({}), getClass: () => ({}) } as unknown as ExecutionContext;
}

describe("Aal2Guard", () => {
  const getAllAndOverride = vi.fn();
  const getNextLevel = vi.fn();
  const guard = new Aal2Guard(
    { getAllAndOverride } as never,
    { getNextLevel } as never
  );

  beforeEach(() => {
    vi.resetAllMocks();
    getAllAndOverride.mockReturnValue(true);
  });

  it("does not call Supabase for routes without MFA policy", async () => {
    getAllAndOverride.mockReturnValue(false);

    await expect(guard.canActivate(context("aal1"))).resolves.toBe(true);
    expect(getNextLevel).not.toHaveBeenCalled();
  });

  it("accepts an AAL2 session without a provider lookup", async () => {
    await expect(guard.canActivate(context("aal2"))).resolves.toBe(true);
    expect(getNextLevel).not.toHaveBeenCalled();
  });

  it("accepts an AAL1 session when no verified factor is enrolled", async () => {
    getNextLevel.mockResolvedValue("aal1");

    await expect(guard.canActivate(context("aal1"))).resolves.toBe(true);
    expect(getNextLevel).toHaveBeenCalledWith("access-token");
  });

  it("requires AAL2 when the account has a verified factor", async () => {
    getNextLevel.mockResolvedValue("aal2");

    await expect(guard.canActivate(context("aal1"))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("fails closed when the verified bearer token is unavailable", async () => {
    await expect(guard.canActivate(context("aal1", null))).rejects.toBeInstanceOf(UnauthorizedException);
    expect(getNextLevel).not.toHaveBeenCalled();
  });
});
