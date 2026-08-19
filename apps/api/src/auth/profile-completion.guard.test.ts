import { PreconditionFailedException, type ExecutionContext } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { ProfileCompletionGuard } from "./profile-completion.guard";

function context(user: { sellerProfileId?: string } | undefined) {
  const request = { user };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => ({}),
    getClass: () => ({})
  } as unknown as ExecutionContext;
}

describe("ProfileCompletionGuard", () => {
  it("allows explicitly marked onboarding endpoints", () => {
    const reflector = { getAllAndOverride: (key: string) => key === "allowIncompleteProfile" };
    const guard = new ProfileCompletionGuard(reflector as never);
    expect(guard.canActivate(context({}))).toBe(true);
  });

  it("rejects other authenticated endpoints until a profile exists", () => {
    const reflector = { getAllAndOverride: () => false };
    const guard = new ProfileCompletionGuard(reflector as never);
    expect(() => guard.canActivate(context({}))).toThrow(PreconditionFailedException);
  });

  it("allows completed profiles and public endpoints", () => {
    const privateReflector = { getAllAndOverride: () => false };
    expect(new ProfileCompletionGuard(privateReflector as never).canActivate(context({ sellerProfileId: "seller-1" }))).toBe(true);

    const publicReflector = { getAllAndOverride: (key: string) => key === "isPublic" };
    expect(new ProfileCompletionGuard(publicReflector as never).canActivate(context(undefined))).toBe(true);
  });
});
