export function toMinorUnits(value: string | number): bigint {
  const normalized = String(value).trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(normalized)) throw new Error("Invalid monetary value");
  const negative = normalized.startsWith("-");
  const [whole, fraction = ""] = normalized.replace("-", "").split(".");
  const minor = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return negative ? -minor : minor;
}

export function fromMinorUnits(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  return `${negative ? "-" : ""}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}

export function calculateProfit(input: {
  revenue: string;
  marketplaceFees?: string;
  refunds?: string;
  returnCosts?: string;
  productCosts?: string;
}) {
  const missingInputs = (["marketplaceFees", "refunds", "returnCosts", "productCosts"] as const).filter(
    (key) => input[key] === undefined
  );
  const profit = toMinorUnits(input.revenue)
    - toMinorUnits(input.marketplaceFees ?? "0")
    - toMinorUnits(input.refunds ?? "0")
    - toMinorUnits(input.returnCosts ?? "0")
    - toMinorUnits(input.productCosts ?? "0");
  return { amount: fromMinorUnits(profit), estimated: missingInputs.length > 0, missingInputs };
}

export function reconcileSettlement(expected?: string, received?: string, tolerance = "1.00") {
  if (expected === undefined) return { status: "UNKNOWN" as const, difference: "0.00" };
  if (received === undefined) return { status: "PENDING" as const, difference: fromMinorUnits(-toMinorUnits(expected)) };
  const difference = toMinorUnits(received) - toMinorUnits(expected);
  return {
    status: (difference < 0n ? -difference : difference) <= toMinorUnits(tolerance) ? ("MATCHED" as const) : ("MISMATCH" as const),
    difference: fromMinorUnits(difference)
  };
}
