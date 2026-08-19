# Local Development

## Prerequisites

- Node.js 20.18 or newer.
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
- `API_URL`
- `MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY`

Do not commit `.env` files.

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
4. Set up TOTP 2FA at `/settings/security`; commerce APIs require AAL2.
5. Complete the seller profile at `/dashboard`.
6. Connect Amazon or enable a CSV import source.
