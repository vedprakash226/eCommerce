import { ForbiddenException, type ExecutionContext } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { Aal2Guard } from "./aal2.guard";

function context(level: "aal1" | "aal2") {
  const request = { user: { assuranceLevel: level } };
  return { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => ({}), getClass: () => ({}) } as unknown as ExecutionContext;
}

describe("Aal2Guard", () => {
  const guard = new Aal2Guard({ getAllAndOverride: () => true } as never);

  it("rejects password-only access to MFA-protected seller data", () => {
    expect(() => guard.canActivate(context("aal1"))).toThrow(ForbiddenException);
  });

  it("accepts a verified second factor", () => {
    expect(guard.canActivate(context("aal2"))).toBe(true);
  });
});
