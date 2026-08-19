import { ForbiddenException, type ExecutionContext } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { AccountGuard } from "./account.guard";

describe("AccountGuard", () => {
  it("rejects a disabled local account", async () => {
    const prisma = { user: { findUnique: vi.fn().mockResolvedValue({ id: "user-1", email: "seller@example.com", emailVerifiedAt: null, status: "DISABLED", sellerProfile: { id: "seller-1" } }) } };
    const guard = new AccountGuard(prisma as never, { getAllAndOverride: () => false } as never);
    const request = { user: { supabaseUserId: "external-1", email: "seller@example.com", assuranceLevel: "aal1" }, headers: {} };
    const context = { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => ({}), getClass: () => ({}) } as unknown as ExecutionContext;
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("provisions a first-time user with a conflict-safe create and re-read", async () => {
    const activeUser = { id: "user-1", email: "seller@example.com", emailVerifiedAt: null, status: "ACTIVE", sellerProfile: null };
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(activeUser),
        createMany: vi.fn().mockResolvedValue({ count: 1 })
      }
    };
    const guard = new AccountGuard(prisma as never, { getAllAndOverride: () => false } as never);
    const request = { user: { supabaseUserId: "external-1", email: "seller@example.com", assuranceLevel: "aal1" }, headers: {} };
    const execution = { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => ({}), getClass: () => ({}) } as unknown as ExecutionContext;

    await expect(guard.canActivate(execution)).resolves.toBe(true);
    expect(prisma.user.createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }));
    expect(request.user).toMatchObject({ localUserId: "user-1", sellerProfileId: undefined });
  });
});
