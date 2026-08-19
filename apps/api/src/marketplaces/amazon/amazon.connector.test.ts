import { describe, expect, it } from "vitest";
import { normalizeAmazonOrder } from "./amazon.connector";

describe("Amazon normalization", () => {
  it("keeps provider payloads behind the connector boundary", () => {
    const order = normalizeAmazonOrder(
      { AmazonOrderId: "AMZ-1", PurchaseDate: "2026-08-18T10:00:00Z", OrderStatus: "Shipped", OrderTotal: { Amount: "499.00", CurrencyCode: "INR" } },
      [{ OrderItemId: "ITEM-1", SellerSKU: " sku-1 ", Title: "Product", QuantityOrdered: 1, ItemPrice: { Amount: "499.00", CurrencyCode: "INR" } }]
    );
    expect(order).toMatchObject({ externalOrderId: "AMZ-1", status: "SHIPPED", currency: "INR" });
    expect(order.items[0]?.sku).toBe("SKU-1");
    expect(order).not.toHaveProperty("AmazonOrderId");
  });

  it("treats Amazon ItemPrice as the complete quantity line amount", () => {
    const order = normalizeAmazonOrder(
      { AmazonOrderId: "AMZ-2", PurchaseDate: "2026-08-18T10:00:00Z", OrderStatus: "Shipped" },
      [{ OrderItemId: "ITEM-2", SellerSKU: "SKU-2", Title: "Pair", QuantityOrdered: 2, ItemPrice: { Amount: "500.00", CurrencyCode: "INR" } }]
    );
    expect(order.revenue).toBe("500.00");
    expect(order.items[0]).toMatchObject({ quantity: 2, unitPrice: "250.00", lineTotal: "500.00" });
  });
});
