import { describe, expect, it } from "vitest";
import { orderQuerySchema, productCostSchema } from "./commerce.js";

describe("commerce boundary schemas", () => {
  it("normalizes and bounds order filters", () => {
    const result = orderQuerySchema.parse({ limit: "100", search: "  SKU-1 " });
    expect(result).toMatchObject({ limit: 100, search: "SKU-1" });
  });

  it("rejects floating point money with excess precision", () => {
    expect(productCostSchema.safeParse({ marketplaceCode: "AMAZON", amount: "10.999" }).success).toBe(false);
  });
});
