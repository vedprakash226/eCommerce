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
5. Set up and verify TOTP 2FA at `/settings/security`; commerce APIs require AAL2.
6. Continue to `/dashboard`, then connect Amazon or enable a CSV import source.

## Manual MVP Smoke Test

1. Sign up with a new email. With confirmation enabled, open the verification link and log in; with confirmation disabled, signup should immediately open `/settings/profile`.
2. Before saving the profile, open `/dashboard`, `/orders`, or `/settings/connections` directly. Each URL must return to `/settings/profile`, and every workspace navigation item except Profile and Log out must be disabled.
3. Save a full name and business/store name. The app must advance to `/settings/security`; Profile and Security are now available, while commerce tabs remain disabled.
4. Enroll a TOTP authenticator, scan the QR code, and verify a current six-digit code. The app must open `/dashboard` and all workspace tabs must become usable. On a later AAL1 login, it must challenge at `/mfa/verify` before opening commerce pages.
5. Create a CSV source, preview a small import, and confirm it. The API returns a queued import and the detail page refreshes until it becomes `COMPLETED`, `PARTIAL`, or `FAILED`.
6. Check direct URLs and both desktop/mobile navigation for Dashboard, Orders, Returns, Settlements, Products, Imports, Connections, Subscription, Notifications, Security, and Profile.

Run the automated gate before considering the smoke test complete:

```bash
npm run verify
npm run test:e2e --workspace @ecommerce/web
```
