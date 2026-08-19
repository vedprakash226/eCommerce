import { describe, expect, it } from "vitest";
import { safeCallbackPath } from "./safe-redirect";

describe("safeCallbackPath", () => {
  it("allows known same-origin application paths", () => {
    expect(safeCallbackPath("/reset-password?code=ok", "https://seller.example")).toBe("/reset-password?code=ok");
  });

  it("rejects network paths and backslash normalization bypasses", () => {
    expect(safeCallbackPath("//evil.example", "https://seller.example")).toBe("/dashboard");
    expect(safeCallbackPath("/\\evil.example", "https://seller.example")).toBe("/dashboard");
    expect(safeCallbackPath("https://evil.example", "https://seller.example")).toBe("/dashboard");
  });
});
