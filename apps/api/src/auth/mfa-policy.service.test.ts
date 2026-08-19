import { ConfigService } from "@nestjs/config";
import { ServiceUnavailableException } from "@nestjs/common";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MfaPolicyService } from "./mfa-policy.service";

const mocks = vi.hoisted(() => ({
  getAuthenticatorAssuranceLevel: vi.fn()
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    auth: { mfa: { getAuthenticatorAssuranceLevel: mocks.getAuthenticatorAssuranceLevel } }
  }))
}));

describe("MfaPolicyService", () => {
  const service = new MfaPolicyService(new ConfigService({
    SUPABASE_URL: "https://project.supabase.co",
    SUPABASE_ANON_KEY: "anon-key"
  }));

  beforeEach(() => vi.resetAllMocks());

  it("returns the authoritative next assurance level for the bearer token", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal2", currentAuthenticationMethods: [] },
      error: null
    });

    await expect(service.getNextLevel("access-token")).resolves.toBe("aal2");
    expect(mocks.getAuthenticatorAssuranceLevel).toHaveBeenCalledWith("access-token");
  });

  it("fails closed without exposing provider errors", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: null,
      error: { message: "provider secret detail" }
    });

    await expect(service.getNextLevel("access-token")).rejects.toMatchObject({
      message: "Authenticator policy could not be verified"
    });
  });

  it("fails closed for an unknown assurance state", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: "aal1", nextLevel: "aal3", currentAuthenticationMethods: [] },
      error: null
    });

    await expect(service.getNextLevel("access-token")).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it("normalizes a valid legacy unenrolled null assurance state to AAL1", async () => {
    mocks.getAuthenticatorAssuranceLevel.mockResolvedValue({
      data: { currentLevel: null, nextLevel: null, currentAuthenticationMethods: [] },
      error: null
    });

    await expect(service.getNextLevel("legacy-access-token")).resolves.toBe("aal1");
  });
});
