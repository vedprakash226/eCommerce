# Local Development

## Prerequisites

- Node.js 22.22.2 or newer.
- npm 10 or newer.
- PostgreSQL 15 or newer.
- Supabase project with email/password auth enabled.

## Environment

Copy `.env.example` to `.env` and fill in:

- `DATABASE_URL`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_JWT_SECRET`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_APP_URL`
- `APP_URL`
- `API_URL`
- `MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY`
- `FLIPKART_OAUTH_CLIENT_ID`, `FLIPKART_OAUTH_CLIENT_SECRET`, and `FLIPKART_OAUTH_REDIRECT_URI` to test Flipkart.
- `MEESHO_API_BASE_URL` and `MEESHO_API_ORDERS_PATH` to test Meesho with the partner contract supplied for your account.

Do not commit `.env` files.

Generate a unique credential-encryption key for each environment. Do not reuse the
example or share a key between development and production:

```bash
openssl rand -base64 32
```

## Supabase Auth Setup

In Supabase Authentication settings:

- Keep the email/password provider enabled.
- Set the site URL to `http://localhost:3000` for local development.
- Add `http://localhost:3000/auth/callback` to the allowed redirect URLs.
- Use an email address that is authorized by the project's built-in test mailer, or configure custom SMTP before testing arbitrary recipient addresses. Hosted test email delivery is intentionally restricted and rate limited.

The signup form reports these provider restrictions separately from invalid email, password-policy, and disabled-signup errors.

## Install And Database

```bash
npm install
npm run db:generate
npm run db:migrate
```

`db:migrate` requires a live PostgreSQL database. Without PostgreSQL, use `npm run db:generate` to validate Prisma client generation only.

## Run

Start the web and API processes together:

```bash
npm run dev
```

Default URLs:

- Web: http://localhost:3000
- API: http://localhost:4000
- API liveness: http://localhost:4000/health/live
- API readiness: http://localhost:4000/health/ready

## Onboarding Flow

1. Create an account at `/signup`.
2. Verify the email through Supabase.
3. Log in at `/login`.
4. Complete the seller profile at `/settings/profile`. Other workspace tabs remain disabled until this step is complete.
5. Continue to `/dashboard`, then connect Flipkart or Meesho from `/settings/connections`.
6. Optionally enable TOTP 2FA at `/settings/security`. Accounts with a verified factor are challenged during future sessions; accounts without one continue at AAL1.

## Manual MVP Smoke Test

1. Sign up with a new email. With confirmation enabled, open the verification link and log in; with confirmation disabled, signup should immediately open `/settings/profile`.
2. Before saving the profile, open `/dashboard`, `/orders`, or `/settings/connections` directly. Each URL must return to `/settings/profile`, and every workspace navigation item except Profile and Log out must be disabled.
3. Save a full name and business/store name. The app must advance to `/dashboard`, and all workspace navigation items must become available without requiring 2FA.
4. Optionally open `/settings/security`, enroll a TOTP authenticator, scan the QR code, and verify a current six-digit code. On a later AAL1 login, an account with this verified factor must challenge at `/mfa/verify`; an account without a verified factor must continue directly to `/dashboard`.
5. Connect Flipkart through OAuth or Meesho with partner-issued credentials, then queue an order sync. Confirm connection health and newly synchronized orders on the dashboard and Orders page.
6. Check direct URLs and both desktop/mobile navigation for Dashboard, Orders, Returns, Settlements, Connections, Subscription, Notifications, Security, and Profile. Confirm Products and Imports are absent and their old URLs do not open a workspace feature.

Run the automated gate before considering the smoke test complete:

```bash
npm run verify
npm run test:e2e --workspace @ecommerce/web
```
