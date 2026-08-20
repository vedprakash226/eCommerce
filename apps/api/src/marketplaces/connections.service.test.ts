import { describe, expect, it, vi } from "vitest";
import { ConnectionsService } from "./connections.service";

describe("ConnectionsService marketplace authorization", () => {
  it("stores a stable Flipkart OAuth connection with encrypted tokens", async () => {
    const transaction = {
      oAuthState: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      marketplaceConnection: { upsert: vi.fn().mockResolvedValue({ id: "connection-1" }) },
      marketplaceCredential: { upsert: vi.fn().mockResolvedValue({}) }
    };
    const prisma = {
      oAuthState: { findUnique: vi.fn().mockResolvedValue({ id: "state-1", sellerProfileId: "seller-1", provider: "FLIPKART", consumedAt: null, expiresAt: new Date(Date.now() + 60_000), redirectTo: "/settings/connections" }) },
      marketplace: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "marketplace-1", capabilities: ["ORDERS"] }) },
      $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) => callback(transaction))
    };
    const vault = { encrypt: vi.fn().mockReturnValue({ ciphertext: "cipher", iv: "iv", authTag: "tag", keyVersion: 1 }) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new ConnectionsService(prisma as never, {} as never, { get: vi.fn((key: string) => key === "APP_URL" ? "http://localhost:3000" : "configured") } as never, vault as never, {} as never, audit as never);
    vi.spyOn(service as never, "exchangeFlipkartCode").mockResolvedValue({ accessToken: "access", refreshToken: "refresh", expiresIn: 3_600 });

    await service.completeFlipkartAuthorization({ state: "s".repeat(32), code: "code" });

    expect(transaction.marketplaceConnection.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { sellerProfileId_marketplaceId_externalSellerId: { sellerProfileId: "seller-1", marketplaceId: "marketplace-1", externalSellerId: "oauth" } },
      create: expect.objectContaining({ externalSellerId: "oauth" })
    }));
    expect(vault.encrypt).toHaveBeenCalledWith(expect.objectContaining({ accessToken: "access", refreshToken: "refresh" }), "connection-1");
  });

  it("validates and stores Meesho credentials atomically", async () => {
    const transaction = {
      marketplaceConnection: { upsert: vi.fn().mockResolvedValue({ id: "connection-1" }) },
      marketplaceCredential: { upsert: vi.fn().mockResolvedValue({}) }
    };
    const prisma = {
      marketplace: { findUniqueOrThrow: vi.fn().mockResolvedValue({ id: "marketplace-1", capabilities: ["ORDERS"] }) },
      $transaction: vi.fn(async (callback: (client: typeof transaction) => unknown) => callback(transaction))
    };
    const context = { requireSellerProfileId: vi.fn().mockReturnValue("seller-1") };
    const vault = { encrypt: vi.fn().mockReturnValue({ ciphertext: "cipher", iv: "iv", authTag: "tag", keyVersion: 1 }) };
    const connectors = { get: vi.fn().mockReturnValue({ validateConnection: vi.fn().mockResolvedValue({ status: "CONNECTED" }) }) };
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    const service = new ConnectionsService(prisma as never, context as never, {} as never, vault as never, connectors as never, audit as never);

    await service.connectMeesho({ localUserId: "user-1" } as never, { sellerId: "seller-1", accessToken: "secret-token-value" });

    expect(connectors.get).toHaveBeenCalledWith("MEESHO");
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(vault.encrypt).toHaveBeenCalledWith({ sellerId: "seller-1", accessToken: "secret-token-value" }, "connection-1");
    expect(transaction.marketplaceCredential.upsert).toHaveBeenCalledOnce();
  });
});
