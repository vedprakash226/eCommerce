import { describe, expect, it } from "vitest";
import { ImportsService } from "./imports.service";

describe("ImportsService preview", () => {
  const service = new ImportsService({} as never, {} as never, {} as never);
  it("validates headers and returns a bounded preview", () => {
    const result = service.preview({
      fileName: "orders.csv", marketplaceCode: "CSV", importType: "ORDERS",
      content: "order_id,order_date,status,sku,product_name,quantity,selling_price\nO-1,2026-08-19T00:00:00Z,SHIPPED,S-1,Product,1,499.00"
    });
    expect(result.valid).toBe(true);
    expect(result.totalRows).toBe(1);
    expect(result.fileHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it("rejects missing required headers", () => {
    const result = service.preview({ fileName: "orders.csv", marketplaceCode: "MEESHO", importType: "ORDERS", content: "order_id,status\nO-1,SHIPPED" });
    expect(result.valid).toBe(false);
    expect(result.missingHeaders).toContain("sku");
  });
});
