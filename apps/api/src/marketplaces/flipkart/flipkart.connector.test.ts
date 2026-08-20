import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectorError } from "../connectors/connector.error";
import { FlipkartConnector, normalizeFlipkartShipments } from "./flipkart.connector";

afterEach(() => vi.unstubAllGlobals());

describe("Flipkart normalization", () => {
  it("groups shipment items into normalized orders without buyer data", () => {
    const [order] = normalizeFlipkartShipments([{ shipmentId: "S-1", orderItems: [
      { orderId: "FK-1", orderItemId: "I-1", sku: "SKU-1", fsn: "Product one", quantity: 2, orderDate: "2026-08-20T10:00:00+05:30", status: "SHIPPED", priceComponents: { sellingPrice: "249.50", totalPrice: "499.00" } }
    ] }]);
    expect(order).toMatchObject({ externalOrderId: "FK-1", status: "SHIPPED", currency: "INR", revenue: "499.00", itemsComplete: false });
    expect(order?.items[0]).toMatchObject({ externalItemId: "I-1", sku: "SKU-1", quantity: 2, unitPrice: "249.50", lineTotal: "499.00" });
    expect(order).not.toHaveProperty("buyerAddress");
  });

  it("rejects malformed provider money", () => {
    expect(() => normalizeFlipkartShipments([{ orderItems: [
      { orderId: "FK-1", orderItemId: "I-1", sku: "SKU-1", quantity: 1, orderDate: "2026-08-20T10:00:00Z", priceComponents: { totalPrice: "10.999" } }
    ] }])).toThrow(ConnectorError);
  });

  it("validates a connection through the read-only shipment filter", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ shipments: [], hasMore: false }), {
      status: 200,
      headers: { "content-type": "application/json" }
    }));
    vi.stubGlobal("fetch", fetchMock);
    const connector = new FlipkartConnector({ get: vi.fn() } as never);

    await expect(connector.validateConnection({ accessToken: "token", accessTokenExpiresAt: "2099-01-01T00:00:00.000Z" }))
      .resolves.toEqual({ status: "CONNECTED" });

    const [url, request] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.flipkart.net/sellers/v3/shipments/filter");
    expect(request).toMatchObject({ method: "POST", headers: { authorization: "Bearer token" } });
    expect(JSON.parse(String(request.body))).toMatchObject({ filter: { type: "preDispatch" }, pagination: { pageSize: 20 } });
  });
});
