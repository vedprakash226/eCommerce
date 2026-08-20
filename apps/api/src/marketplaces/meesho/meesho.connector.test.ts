import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectorError } from "../connectors/connector.error";
import { MeeshoConnector, normalizeMeeshoOrder } from "./meesho.connector";

afterEach(() => vi.unstubAllGlobals());

describe("Meesho normalization", () => {
  it("normalizes the partner order envelope", () => {
    expect(normalizeMeeshoOrder({
      orderId: "MS-1", orderDate: "2026-08-20T10:00:00+05:30", status: "ready_to_ship", currency: "INR",
      items: [{ itemId: "I-1", sku: "SKU-1", title: "Kurta", quantity: 2, unitPrice: "199.50" }]
    })).toMatchObject({ externalOrderId: "MS-1", status: "CONFIRMED", revenue: "399.00", currency: "INR", itemsComplete: true });
  });

  it("rejects incomplete provider payloads", () => {
    expect(() => normalizeMeeshoOrder({ orderId: "MS-1", orderDate: "bad", items: [] })).toThrow(ConnectorError);
  });

  it("validates credentials against the configured partner host", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ orders: [], hasMore: false }), {
      status: 200,
      headers: { "content-type": "application/json" }
    }));
    vi.stubGlobal("fetch", fetchMock);
    const config = { get: vi.fn((key: string) => key === "MEESHO_API_BASE_URL" ? "https://partner.example/api/" : "/v1/orders") };
    const connector = new MeeshoConnector(config as never);

    await expect(connector.validateConnection({ sellerId: "seller-1", accessToken: "secret-token" }))
      .resolves.toEqual({ status: "CONNECTED", externalSellerId: "seller-1" });

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("https://partner.example/v1/orders?sellerId=seller-1&limit=1");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { authorization: "Bearer secret-token", accept: "application/json" }
    });
  });
});
