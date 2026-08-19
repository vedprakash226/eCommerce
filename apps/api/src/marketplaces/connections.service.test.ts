import { describe, expect, it, vi } from "vitest";
import { ConnectionsService } from "./connections.service";

describe("ConnectionsService Amazon authorization", () => {
  it("keeps each Amazon seller under the provider seller identifier", async () => {
    const transaction = {
      oAuthState: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      marketplaceConnection: { upsert: vi.fn().mockResolvedValue({ id: "connection-1" }) },
      marketplaceCredential: { upsert: vi.fn().mockResolvedValue({}) }
    };
    const prisma = {
      oAuthState: { findUnique: vi.fn().mockResolvedValue({ id: "state-1", sellerProfileId: "seller-1", provider: "AMAZON", consumedAt: null, expiresAt: new Date(Date.now() + 60_000), redirectTo: "/settings/connections" }) },
      marketplace: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "marketplace-1", capabilities: ["ORDERS"] }) },
      $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) => callback(transaction))
    };
    const vault = { encrypt: vi.fn().mockReturnValue({ ciphertext: "cipher", iv: "iv", authTag: "tag", keyVersion: 1 }) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new ConnectionsService(prisma as never, {} as never, { get: vi.fn((key: string) => key === "APP_URL" ? "http://localhost:3000" : "configured") } as never, vault as never, {} as never, audit as never);
    vi.spyOn(service as never, "exchangeAmazonCode").mockResolvedValue({ refreshToken: "refresh" });

    await service.completeAmazonAuthorization({ state: "s".repeat(32), code: "code", externalSellerId: "A1SELLER123" });

    expect(transaction.marketplaceConnection.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { sellerProfileId_marketplaceId_externalSellerId: { sellerProfileId: "seller-1", marketplaceId: "marketplace-1", externalSellerId: "A1SELLER123" } },
      create: expect.objectContaining({ externalSellerId: "A1SELLER123" })
    }));
    expect(vault.encrypt).toHaveBeenCalledWith(expect.objectContaining({ externalSellerId: "A1SELLER123" }), "connection-1");
  });
});
