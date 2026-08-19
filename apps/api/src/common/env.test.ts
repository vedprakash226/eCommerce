import { describe, expect, it } from "vitest";
import { validateEnv } from "./env";

const base = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/app",
  SUPABASE_URL: "https://example.supabase.co",
  MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
};

describe("validateEnv", () => {
  it("accepts the minimum safe API configuration", () => {
    expect(validateEnv(base)).toMatchObject({ NODE_ENV: "test" });
  });

  it("rejects an invalid encryption key", () => {
    expect(() => validateEnv({ ...base, MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY: "not-a-key" })).toThrow(/32-byte key/i);
  });

  it("rejects partially configured providers", () => {
    expect(() => validateEnv({ ...base, RAZORPAY_KEY_ID: "key" })).toThrow(/Razorpay configuration must be complete/i);
    expect(() => validateEnv({ ...base, AMAZON_LWA_CLIENT_ID: "client" })).toThrow(/Amazon configuration must be complete/i);
  });
});
