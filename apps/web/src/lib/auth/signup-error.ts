type SignupAuthError = {
  code?: unknown;
  status?: unknown;
};

const messagesByCode: Record<string, string> = {
  email_address_invalid: "Enter a valid email address.",
  email_address_not_authorized:
    "This email address cannot receive verification emails from the current authentication provider. Use an approved test address or ask the project owner to configure custom SMTP.",
  weak_password:
    "Your password does not meet the authentication provider's security policy. Use at least 12 characters with uppercase and lowercase letters, a number, and a symbol.",
  over_email_send_rate_limit:
    "The verification email limit has been reached. With Supabase's built-in mailer, wait up to one hour or configure custom SMTP before trying again.",
  over_request_rate_limit:
    "Too many signup attempts were made. Wait a few minutes before trying again.",
  signup_disabled: "New account signup is currently disabled.",
  email_provider_disabled: "Email signup is currently disabled.",
  user_already_exists: "If an account already exists for this email, log in or reset your password.",
  email_exists: "If an account already exists for this email, log in or reset your password.",
  captcha_failed: "The security check failed. Refresh the page and try again."
};

export function signupErrorMessage(error: unknown): string {
  if (typeof error !== "object" || error === null) {
    return "Account creation is temporarily unavailable. Please try again later.";
  }

  const { code, status } = error as SignupAuthError;
  if (typeof code === "string" && messagesByCode[code]) {
    return messagesByCode[code];
  }
  if (status === 429) {
    return "Too many signup attempts were made. Wait a few minutes before trying again.";
  }
  if (status === 0 || (typeof status === "number" && status >= 500)) {
    return "Account creation is temporarily unavailable. Please try again later.";
  }
  return "Account creation failed. Check your email and password, then try again.";
}
