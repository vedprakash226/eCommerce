import { describe, expect, it } from "vitest";
import { signupErrorMessage } from "./signup-error";

describe("signupErrorMessage", () => {
  it.each([
    ["email_address_invalid", "Enter a valid email address."],
    ["email_address_not_authorized", "This email address cannot receive verification emails from the current authentication provider. Use an approved test address or ask the project owner to configure custom SMTP."],
    ["weak_password", "Your password does not meet the authentication provider's security policy. Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol."],
    ["over_email_send_rate_limit", "The verification email limit has been reached. With Supabase's built-in mailer, wait up to one hour or configure custom SMTP before trying again."],
    ["over_request_rate_limit", "Too many signup attempts were made. Wait a few minutes before trying again."],
    ["signup_disabled", "New account signup is currently disabled."],
    ["email_provider_disabled", "Email signup is currently disabled."],
    ["user_already_exists", "If an account already exists for this email, log in or reset your password."],
    ["email_exists", "If an account already exists for this email, log in or reset your password."],
    ["captcha_failed", "The security check failed. Refresh the page and try again."]
  ])("maps %s to an actionable message", (code, message) => {
    expect(signupErrorMessage({ code })).toBe(message);
  });

  it("uses a safe fallback for unknown provider errors", () => {
    expect(signupErrorMessage({ code: "database_error", status: 500, message: "sensitive provider detail" }))
      .toBe("Account creation is temporarily unavailable. Please try again later.");
  });

  it("treats a failed network request as temporarily unavailable", () => {
    expect(signupErrorMessage({ status: 0 }))
      .toBe("Account creation is temporarily unavailable. Please try again later.");
  });
});
