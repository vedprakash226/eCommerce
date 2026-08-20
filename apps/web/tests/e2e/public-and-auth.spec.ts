import { expect, test } from "@playwright/test";

test("renders the public seller entry point", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: /operate Flipkart and Meesho/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /log in/i })).toBeVisible();
});

test("retired Product and Import routes are not exposed", async ({ page }) => {
  for (const path of ["/products", "/imports"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  }
});

test("redirects an anonymous seller away from the workspace", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
});

test("keeps the login experience usable on a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Log in" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test("shows an actionable signup provider error without creating an account", async ({ page }) => {
  let submittedEmail: string | undefined;
  let signupRequests = 0;

  await page.route("**/auth/v1/signup**", async (route) => {
    signupRequests += 1;
    submittedEmail = route.request().postDataJSON().email;
    await route.fulfill({
      status: 429,
      contentType: "application/json",
      headers: { "x-supabase-api-version": "2024-01-01" },
      body: JSON.stringify({
        code: "over_email_send_rate_limit",
        error_code: "over_email_send_rate_limit",
        message: "Email rate limit exceeded"
      })
    });
  });

  await page.goto("/signup");
  await page.getByLabel("Work email").fill("Seller.Signup+Test@Example.com");
  await page.getByLabel("Password").fill("safe-password-123");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page.locator("form").getByRole("alert")).toHaveText("The verification email limit has been reached. With Supabase's built-in mailer, wait up to one hour or configure custom SMTP before trying again.");
  await expect(page.getByRole("button", { name: "Create account" })).toBeEnabled();
  expect(signupRequests).toBe(1);
  expect(submittedEmail).toBe("seller.signup+test@example.com");
});

test("sends confirmation-required signups to the verification screen", async ({ page }) => {
  await page.route("**/auth/v1/signup**", async (route) => {
    const now = new Date().toISOString();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "00000000-0000-4000-8000-000000000001",
        aud: "authenticated",
        role: "authenticated",
        email: "seller@example.com",
        app_metadata: { provider: "email", providers: ["email"] },
        user_metadata: {},
        identities: [],
        created_at: now,
        updated_at: now
      })
    });
  });

  await page.goto("/signup");
  await page.getByLabel("Work email").fill("seller@example.com");
  await page.getByLabel("Password").fill("safe-password-123");
  await page.getByRole("button", { name: "Create account" }).click();

  await expect(page).toHaveURL(/\/verify-email$/);
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("does not report a development CSP eval violation on signup", async ({ page }) => {
  const cspErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("is not supported in this environment")) {
      cspErrors.push(message.text());
    }
  });

  await page.goto("/signup");
  await page.waitForLoadState("networkidle");

  expect(cspErrors).toEqual([]);
});
