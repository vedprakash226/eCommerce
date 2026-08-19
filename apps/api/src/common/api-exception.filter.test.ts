import { describe, expect, it } from "vitest";
import { safeRequestPath } from "./api-exception.filter";

describe("safeRequestPath", () => {
  it("removes OAuth query credentials before logging or telemetry", () => {
    expect(safeRequestPath("/api/v1/marketplace-connections/amazon/oauth/callback?state=secret&spapi_oauth_code=code"))
      .toBe("/api/v1/marketplace-connections/amazon/oauth/callback");
  });
});
