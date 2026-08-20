# Deployment

## Environments

Use separate Supabase projects, databases, Flipkart/Meesho/Razorpay applications, encryption keys, and webhook secrets for local, staging, and production. Never reuse production credentials in CI. The web deploys independently to a Next.js host; the API deploys as a Node container/service with PostgreSQL network access.

## Release order

1. Back up the database and confirm restore evidence.
2. Use Node.js 22.22.2 or newer. Run `npm ci`, Prisma validation, lint, typecheck, unit tests, Playwright, build, the API container health smoke, and dependency audit against the exact source revision.
3. Apply `prisma migrate deploy` once.
4. Deploy API, verify `/health/live` and `/health/ready`, then deploy web.
5. Exercise login/MFA, dashboard, both marketplace connections, an order sync, and a staging webhook; monitor errors and failed jobs.

## Configuration

Required variables are documented in `.env.example`. Production must provide HTTPS application/API origins, database URL, Supabase URLs/keys, and a 32-byte credential encryption key. Flipkart, Meesho, and Razorpay variables enable their workflows. Configure the Razorpay webhook URL as `/api/v1/subscription/webhooks/razorpay` and preserve raw bodies.

Operational recovery, backup verification, alerts, and rollback checks are in `docs/operations/runbook.md`.
