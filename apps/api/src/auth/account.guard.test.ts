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
});
