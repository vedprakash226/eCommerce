import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyRazorpaySignature } from "./subscription.service";

describe("Razorpay webhook verification", () => {
  it("verifies the exact raw body and rejects tampering", () => {
    const raw = Buffer.from('{"event":"subscription.activated"}');
    const signature = createHmac("sha256", "secret").update(raw).digest("hex");
    expect(verifyRazorpaySignature(raw, signature, "secret")).toBe(true);
    expect(verifyRazorpaySignature(Buffer.from(`${raw.toString()} `), signature, "secret")).toBe(false);
  });
});
