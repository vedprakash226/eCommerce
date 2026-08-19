import { describe, expect, it } from "vitest";
import { calculateProfit, reconcileSettlement } from "./money";

describe("financial calculations", () => {
  it("calculates explainable profit without floating point drift", () => {
    expect(calculateProfit({ revenue: "1000.10", marketplaceFees: "100.05", refunds: "50", returnCosts: "10", productCosts: "400" })).toEqual({
      amount: "440.05",
      estimated: false,
      missingInputs: []
    });
  });

  it("marks missing inputs and deterministic reconciliation states", () => {
    expect(calculateProfit({ revenue: "10.00" }).estimated).toBe(true);
    expect(reconcileSettlement("100.00", "100.50").status).toBe("MATCHED");
    expect(reconcileSettlement("100.00", "90.00").status).toBe("MISMATCH");
    expect(reconcileSettlement("100.00").status).toBe("PENDING");
  });
});
