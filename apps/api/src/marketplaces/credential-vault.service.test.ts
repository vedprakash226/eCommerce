import { ConfigService } from "@nestjs/config";
import { describe, expect, it } from "vitest";
import { CredentialVaultService } from "./credential-vault.service";

describe("CredentialVaultService", () => {
  it("encrypts with authenticated context and detects tampering", () => {
    const config = new ConfigService({ MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64") });
    const vault = new CredentialVaultService(config);
    const encrypted = vault.encrypt({ refreshToken: "sensitive" }, "connection-1");
    expect(encrypted.ciphertext).not.toContain("sensitive");
    expect(vault.decrypt(encrypted, "connection-1")).toEqual({ refreshToken: "sensitive" });
    expect(() => vault.decrypt({ ...encrypted, authTag: Buffer.alloc(16).toString("base64") }, "connection-1")).toThrow();
    expect(() => vault.decrypt(encrypted, "connection-2")).toThrow();
  });
});
