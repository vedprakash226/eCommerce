import { ConfigService } from "@nestjs/config";
import { UnauthorizedException, type ExecutionContext } from "@nestjs/common";
import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { AuthGuard } from "./auth.guard";

const secret = "this-is-a-long-legacy-jwt-secret-for-tests";

function context(token: string) {
  const request = { headers: { authorization: `Bearer ${token}` } };
  return {
    request,
    context: { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => ({}), getClass: () => ({}) } as unknown as ExecutionContext
  };
}

async function token(overrides: { issuer?: string; audience?: string } = {}) {
  return new SignJWT({ email: "seller@example.com", role: "authenticated", aal: "aal2" })
    .setProtectedHeader({ alg: "HS256" }).setSubject("user-1")
    .setIssuer(overrides.issuer ?? "https://project.supabase.co/auth/v1")
    .setAudience(overrides.audience ?? "authenticated").setIssuedAt().setExpirationTime("5m")
    .sign(new TextEncoder().encode(secret));
}

describe("AuthGuard", () => {
  it("validates legacy tokens with issuer, audience, role, and assurance level", async () => {
    const guard = new AuthGuard(new ConfigService({ SUPABASE_URL: "https://project.supabase.co", SUPABASE_JWT_SECRET: secret }), { getAllAndOverride: () => false } as never);
    const input = context(await token());
    await expect(guard.canActivate(input.context)).resolves.toBe(true);
    expect(input.request).toHaveProperty("user.assuranceLevel", "aal2");
  });

  it("rejects a correctly signed token for the wrong audience", async () => {
    const guard = new AuthGuard(new ConfigService({ SUPABASE_URL: "https://project.supabase.co", SUPABASE_JWT_SECRET: secret }), { getAllAndOverride: () => false } as never);
    await expect(guard.canActivate(context(await token({ audience: "other" })).context)).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
