import { describe, expect, it } from "vitest";
import { validateEnv } from "./env";

const base = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/app",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "test-anon-key",
  MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
};

describe("validateEnv", () => {
  it("accepts the minimum safe API configuration", () => {
    expect(validateEnv(base)).toMatchObject({ NODE_ENV: "test" });
  });

  it("rejects an invalid encryption key", () => {
    expect(() => validateEnv({ ...base, MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY: "not-a-key" })).toThrow(/32-byte key/i);
  });

  it("requires the Supabase anonymous key for conditional MFA checks", () => {
    const { SUPABASE_ANON_KEY: _missing, ...withoutAnonKey } = base;
    expect(() => validateEnv(withoutAnonKey)).toThrow(/SUPABASE_ANON_KEY/i);
  });

  it("rejects partially configured providers", () => {
    expect(() => validateEnv({ ...base, RAZORPAY_KEY_ID: "key" })).toThrow(/Razorpay configuration must be complete/i);
    expect(() => validateEnv({ ...base, FLIPKART_OAUTH_CLIENT_ID: "client" })).toThrow(/Flipkart configuration must be complete/i);
    expect(() => validateEnv({ ...base, MEESHO_API_BASE_URL: "https://partner.example" })).toThrow(/Meesho configuration must be complete/i);
  });

  it("keeps Meesho requests on the configured HTTPS provider", () => {
    expect(() => validateEnv({ ...base, MEESHO_API_BASE_URL: "http://partner.example", MEESHO_API_ORDERS_PATH: "/orders" })).toThrow(/HTTPS/i);
    expect(() => validateEnv({ ...base, MEESHO_API_BASE_URL: "https://partner.example", MEESHO_API_ORDERS_PATH: "//untrusted.example/orders" })).toThrow(/configured API host/i);
  });
});
