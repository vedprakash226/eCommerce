# eCommerce Seller SaaS

Multi-marketplace seller management SaaS MVP for Indian ecommerce sellers.

## Product Scope

This repository implements the first public-release scope:

- Supabase authentication, email recovery, TOTP MFA, protected seller workspace, and tenant isolation.
- Encrypted Flipkart OAuth and Meesho partner API connections with incremental order synchronization.
- Unified orders, returns, settlements, reconciliation, product costs, and estimated profit.
- Dashboard, Needs Attention, notifications, and marketplace health.
- Razorpay trial/subscription lifecycle kept separate from seller settlements.
- Secure headers, request IDs, audit logs, readiness checks, rate limits, CI, and operational runbooks.

Architecture and implementation decisions are indexed in [`docs/planning/README.md`](docs/planning/README.md).

## Setup

```bash
npm install
cp .env.example .env
npm run db:generate
npm run db:migrate
npm run dev
```

The app expects Supabase and PostgreSQL configuration in `.env`. Flipkart, Meesho, and Razorpay workflows remain disabled until their corresponding credentials are supplied. Generate `MARKETPLACE_CREDENTIAL_ENCRYPTION_KEY` with `openssl rand -base64 32`.

## Verification

```bash
npm run verify
```

API routes are served below `/api/v1`; health checks are `/health/live` and `/health/ready`. The web application is available at `http://localhost:3000` and the API at `http://localhost:4000` by default.
