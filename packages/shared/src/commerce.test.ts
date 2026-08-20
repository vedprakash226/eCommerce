import { describe, expect, it } from "vitest";
import { marketplaceCodeSchema, orderQuerySchema, productCostSchema } from "./commerce.js";

describe("commerce boundary schemas", () => {
  it("normalizes and bounds order filters", () => {
    const result = orderQuerySchema.parse({ limit: "100", search: "  SKU-1 " });
    expect(result).toMatchObject({ limit: 100, search: "SKU-1" });
  });

  it("rejects floating point money with excess precision", () => {
    expect(productCostSchema.safeParse({ marketplaceCode: "FLIPKART", amount: "10.999" }).success).toBe(false);
  });

  it("exposes only first-release marketplaces", () => {
    expect(marketplaceCodeSchema.options).toEqual(["FLIPKART", "MEESHO"]);
    expect(marketplaceCodeSchema.safeParse("AMAZON").success).toBe(false);
    expect(marketplaceCodeSchema.safeParse("CSV").success).toBe(false);
  });
});
