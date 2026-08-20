import { describe, expect, it } from "vitest";
import { safeRequestPath } from "./api-exception.filter";

describe("safeRequestPath", () => {
  it("removes OAuth query credentials before logging or telemetry", () => {
    expect(safeRequestPath("/api/v1/marketplace-connections/flipkart/oauth/callback?state=secret&code=secret"))
      .toBe("/api/v1/marketplace-connections/flipkart/oauth/callback");
  });
});
