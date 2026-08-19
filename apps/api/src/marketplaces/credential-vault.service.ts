import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type EncryptedCredential = { ciphertext: string; iv: string; authTag: string; keyVersion: number };

@Injectable()
export class CredentialVaultService {
  constructor(private readonly config: ConfigService) {}

  encrypt(value: Record<string, string>, context: string): EncryptedCredential {
    const key = this.key();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(context));
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
    return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), authTag: cipher.getAuthTag().toString("base64"), keyVersion: 1 };
  }

  decrypt(value: EncryptedCredential, context: string): Record<string, string> {
    try {
      const decipher = createDecipheriv("aes-256-gcm", this.key(), Buffer.from(value.iv, "base64"));
      decipher.setAAD(Buffer.from(context));
      decipher.setAuthTag(Buffer.from(value.authTag, "base64"));
      const plaintext = Buffer.concat([decipher.update(Buffer.from(value.ciphertext, "base64")), decipher.final()]);
      return JSON.parse(plaintext.toString("utf8")) as Record<string, string>;
    } catch {
      throw new ServiceUnavailableException("Marketplace credential could not be decrypted");
    }
  }

  private key(): Buffer {
    const encoded = this.config.get<string>("MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY");
    if (!encoded) throw new ServiceUnavailableException("Marketplace credential encryption is not configured");
    const key = Buffer.from(encoded, "base64");
    if (key.length !== 32) throw new ServiceUnavailableException("Marketplace credential encryption key must be 32 bytes");
    return key;
  }
}
