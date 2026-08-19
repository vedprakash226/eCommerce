# Architecture

## Shape

The system is a modular monolith with two deployable processes and one PostgreSQL database:

```text
Browser -> Next.js server components/actions -> NestJS REST API -> PostgreSQL
                                      |              |
                               Supabase Auth    Amazon / Razorpay
```

- `apps/web`: Next.js presentation and server-only API data access. Browser components never receive API bearer tokens.
- `apps/api`: NestJS authentication, authorization, domains, connector execution, scheduled jobs, billing webhooks, and health endpoints.
- `packages/shared`: public Zod contracts and stable DTO vocabulary.
- `packages/db`: Prisma schema, migrations, generated client boundary.

## Domain boundaries

Identity/profile, connections/credentials, synchronization/imports, catalog, orders, returns, settlements, analytics, subscription billing, notifications, and audit are separate modules. Marketplace payloads terminate inside connector/import adapters and become normalized records before reaching UI contracts.

All seller-owned queries obtain `sellerProfileId` from the authenticated local account. No controller accepts tenant identity from browser input. Subscription billing and settlement analytics have no schema relationship.

## Upgrade triggers

Split a worker only if scheduled sync materially harms API latency or deployments. Add a queue/cache/analytics store only after PostgreSQL-backed work misses measured reliability or latency objectives. Do not introduce infrastructure based only on forecasted scale.
