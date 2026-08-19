import { describe, expect, it } from "vitest";
import { passwordSchema, sellerProfileSchema } from "./seller-profile.js";

describe("sellerProfileSchema", () => {
  it("accepts a valid seller profile", () => {
    const result = sellerProfileSchema.safeParse({
      fullName: "Ved Prakash",
      businessName: "North Star Store",
      phoneNumber: "+919876543210"
    });

    expect(result.success).toBe(true);
  });

  it("rejects invalid phone numbers", () => {
    const result = sellerProfileSchema.safeParse({
      fullName: "Ved Prakash",
      businessName: "North Star Store",
      phoneNumber: "not-a-phone"
    });

    expect(result.success).toBe(false);
  });
});

describe("passwordSchema", () => {
  it("requires length plus a letter and number", () => {
    expect(passwordSchema.safeParse("longpasswordonly").success).toBe(false);
    expect(passwordSchema.safeParse("safe-password-123").success).toBe(true);
  });
});
