# Multi-Marketplace Seller SaaS MVP Plan

## Summary

Create Markdown planning docs under `docs/planning/` only. No application code in this task.

The MVP should be a modular monolith split into two deployable apps: `Next.js` frontend and `NestJS` backend, sharing one PostgreSQL database. This follows the user preference for separate frontend/backend scaling while keeping infrastructure simple.

Primary decisions:

- Frontend: `Next.js`, Tailwind CSS, shadcn/ui.
- Backend: `NestJS` REST API.
- Database: PostgreSQL.
- ORM: Prisma.
- Auth: Supabase Auth for email/password, reset password, email verification, sessions, and TOTP 2FA.
- Jobs: PostgreSQL-backed jobs with `pg-boss`; no Redis for MVP.
- Storage: S3-compatible object storage, preferably Cloudflare R2 for CSV uploads.
- Billing: Razorpay subscriptions only for SaaS billing.
- Monitoring: Sentry plus structured logs.
- Deployment: Vercel for frontend, Render/Railway/Fly.io for backend worker/API, managed PostgreSQL, R2 storage.

Marketplace API assumptions are source-bound:

- Amazon starts with SP-API because it officially supports seller data access for orders, shipments, payments, and related seller workflows.
- Flipkart has official seller APIs for orders, returns, listings, and settlement/payment concepts.
- Meesho should start as CSV/report import unless official API access is confirmed during onboarding.

Sources checked:

- Amazon SP-API: https://developer.amazonservices.com/
- Flipkart Seller API: https://seller.flipkart.com/api-docs/FMSAPI.html
- Flipkart API overview: https://seller.flipkart.com/api-docs/FMPlatOverview.html
- Meesho supplier portal: https://supplier.meesho.com/

## Documentation To Create

Create these files:

- `docs/planning/README.md`
- `docs/planning/00-mvp-scope.md`
- `docs/planning/01-architecture.md`
- `docs/planning/02-tech-stack.md`
- `docs/planning/03-database-design.md`
- `docs/planning/04-security.md`
- `docs/planning/05-marketplace-integrations.md`
- `docs/planning/06-sync-strategy.md`
- `docs/planning/07-deployment.md`
- `docs/planning/08-testing-strategy.md`
- `docs/planning/09-implementation-phases.md`
- `docs/planning/10-codex-workflow.md`
- `docs/planning/11-mvp-backlog.md`

`README.md` should link them in this order and state that these are planning documents, not implementation code.

## Key Architecture Content

Document the system as:

- `apps/web`: Next.js frontend.
- `apps/api`: NestJS backend, REST API, auth verification, marketplace integrations, billing webhooks, sync orchestration.
- `packages/shared`: shared TypeScript types, validation schemas, constants.
- `packages/db`: Prisma schema, migrations, database client.
- `docs`: architecture, ADRs, product, security, planning.

Core domains:

- Identity and seller profile.
- Marketplace connections and credentials.
- Normalized ecommerce data: products, orders, returns, settlements.
- Sync and imports.
- Profit analytics.
- SaaS subscription billing.
- Notifications and audit logs.

Keep billing isolated:

- Razorpay subscription tables and webhooks must never write marketplace settlement rows.
- Marketplace settlements are read-only analytics about money owed to sellers.
- The platform must never process seller payouts or marketplace payments.

## Database Plan

Use these initial entities:

- `User`: Supabase auth user mirror; email, role, status.
- `SellerProfile`: one business workspace per seller.
- `Marketplace`: Amazon, Flipkart, Meesho, CSV, future connectors.
- `MarketplaceConnection`: seller connection, status, capabilities, last sync.
- `MarketplaceCredential`: encrypted tokens/secrets; sensitive.
- `SyncState`: cursor, last success/failure, retry metadata.
- `Product`: internal master product/SKU.
- `MarketplaceProduct`: marketplace SKU/listing mapping.
- `ProductCost`: seller-entered cost by SKU/marketplace.
- `Order` and `OrderItem`: normalized order model.
- `Return`: normalized return/RTO/refund/loss data.
- `Settlement` and `SettlementLine`: reconciliation records.
- `ImportJob`: CSV import lifecycle and failures.
- `Notification`: simple Needs Attention alerts.
- `Subscription`: SaaS plan/trial/status.
- `AuditLog`: security and sensitive actions.

Important indexes:

- Tenant scoping: `seller_profile_id` on all seller-owned tables.
- Orders: `(seller_profile_id, order_date)`, `(seller_profile_id, marketplace_id, order_date)`, external marketplace order unique key.
- Order search: normalized `order_id`, `sku`, optional trigram later.
- Returns: `(seller_profile_id, return_date)`, `(seller_profile_id, marketplace_id)`.
- Settlements: `(seller_profile_id, marketplace_id, settlement_date)`, reconciliation status.
- Sync/import jobs: status, scheduled time, connection id.

## Marketplace And Sync Plan

Connector interface should stay small:

```ts
interface MarketplaceConnector {
  marketplace: MarketplaceType;
  capabilities: MarketplaceCapability[];
  validateConnection(input: ConnectionInput): Promise<ConnectionHealth>;
  syncOrders(input: SyncInput): Promise<SyncResult>;
  syncReturns?(input: SyncInput): Promise<SyncResult>;
  syncSettlements?(input: SyncInput): Promise<SyncResult>;
}
```

Data flow:

Marketplace API or CSV -> connector -> validation -> normalization -> idempotent upsert -> PostgreSQL -> dashboard/API.

Rules:

- Marketplace-specific payloads stay inside connector modules.
- Store external IDs and use unique constraints for deduplication.
- Use cursor/incremental sync where supported.
- Store raw payload samples only for failed imports/sync diagnostics, encrypted or access-restricted, with retention such as 30 days.
- Do not store buyer PII unless required for product behavior.

Sync frequency:

- Orders: every 2-4 hours for active connections, plus manual sync.
- Returns: every 6-12 hours.
- Settlements: daily.
- Inventory: defer unless required by the first seller cohort.
- Retry transient failures with exponential backoff.
- Mark auth/token failures as reconnect required.

Jobs:

- Use `pg-boss` or an equivalent PostgreSQL-backed job table.
- No Redis for MVP.
- Add Redis or managed queue only when Postgres jobs become a measured bottleneck.

## Security Plan

Authentication:

- Supabase Auth for signup, login, logout, email verification, forgot/reset password, secure sessions, and TOTP 2FA.
- NestJS validates auth tokens and enforces seller ownership on every API request.

Credentials:

- Store marketplace credentials encrypted with envelope encryption.
- Keep encryption keys in managed environment secrets.
- Never log tokens, refresh tokens, API keys, authorization headers, raw webhook secrets, or full marketplace payloads.
- Restrict credential decryption to connector services only.

API and app security:

- Validate all input with schemas.
- Enforce tenant authorization on every query.
- Validate Razorpay webhook signatures.
- Limit request body size and CSV upload size.
- Validate CSV MIME, extension, headers, and row count.
- Use secure cookies/headers, CSRF protection where relevant, dependency scanning, secret scanning, and audit logs.

Privacy:

- Avoid storing customer addresses, phone numbers, buyer email, payment instruments, and unnecessary personal data.
- Store only seller analytics fields needed for orders, returns, settlements, and profit calculations.

## Implementation Phases

### Phase 0: Architecture and setup

- Create repo structure, tooling, lint/typecheck/test config, Prisma, CI, env templates, app shell.
- Acceptance: empty apps build, CI passes, database connects locally.

### Phase 1: Authentication and seller account

- Supabase Auth integration, protected routes, seller profile, 2FA setup, security baseline.
- Acceptance: seller can sign up, verify, log in/out, reset password, and access only own profile.

### Phase 2: Core domain and database

- Prisma models and migrations for marketplaces, products, orders, returns, settlements, subscriptions, audit logs.
- Acceptance: schema supports tenant-scoped normalized data and required indexes.

### Phase 3: Connector framework

- Minimal connector interface, capability registry, sync state, normalized DTOs, error categories.
- Acceptance: fake connector can run idempotent sync tests.

### Phase 4: First marketplace integration

- Implement Amazon first because SP-API is the richest documented source for orders and payments.
- Acceptance: read-only connection, auth/token storage, order sync, connection health.

### Phase 5: Unified orders

- Orders API, filters, search by order ID/SKU, pagination, details screen.
- Acceptance: seller can browse normalized orders without marketplace-specific frontend models.

### Phase 6: Returns and settlements

- Returns screen, settlement analytics, reconciliation statuses.
- Acceptance: matched, pending, mismatch, unknown states are calculated and visible.

### Phase 7: Profit analytics

- Product cost entry, manual SKU mapping, explainable profit calculation inputs.
- Acceptance: estimated profit and margin display with missing-data indicators.

### Phase 8: CSV/import support

- Upload, header validation, preview, confirm import, process rows, show failures.
- Acceptance: Meesho/generic CSV imports normalize into internal models.

### Phase 9: Dashboard and Needs Attention

- KPIs, trend chart, recent orders, connection health, simple alerts.
- Acceptance: dashboard shows revenue, orders, estimated profit, return rate, and actionable sync/import/reconciliation issues.

### Phase 10: Subscription

- Trial, plans, Razorpay checkout/webhook, subscription status, access enforcement.
- Acceptance: SaaS billing works independently from marketplace settlement data.

### Phase 11: Production readiness

- Backups, monitoring, logs, Sentry, rate limits, security review, staging validation, light load test.
- Acceptance: staging and production are deployable with documented recovery and operational checks.

## Testing Plan

Prioritize:

- Auth and authorization tests.
- Credential encryption/decryption boundary tests.
- Marketplace normalization unit tests.
- Idempotent sync tests.
- CSV validation/import failure tests.
- Profit calculation tests.
- Settlement reconciliation tests.
- Razorpay webhook signature/status tests.
- API integration tests for tenant isolation.
- Minimal Playwright E2E for signup, connection setup, orders, dashboard.

Avoid arbitrary coverage targets; require meaningful tests around risky behavior.

## Backlog

P0 before launch:

- Auth, 2FA, seller profile, marketplace connections, Amazon integration, CSV import, orders, returns, settlements, profit, subscription, dashboard, audit/security baseline.

P1 soon after launch:

- Flipkart integration, better import templates, export reports, notification emails, materialized analytics views, improved SKU mapping.

P2 future:

- AI suggestions, advanced return prediction, inventory automation, repricing, accounting integrations, warehouse tools, mobile app.

Explicitly out of scope:

- Microservices, Kubernetes, Kafka, ClickHouse, Elasticsearch, seller payouts, marketplace payment processing, enterprise SSO, agency/multi-client accounts, advertising management, ML automation.

## Codex Workflow

Plan docs should instruct Codex tasks to be small, vertical, and reviewable:

- One schema/migration task at a time.
- One API slice with tests at a time.
- One UI workflow at a time.
- One connector capability at a time.
- No auto-commit, push, merge, release, or destructive work without explicit user authorization.

Suggested AGENTS.md additions:

- Preserve billing/settlement separation.
- Marketplace credentials are sensitive and must never be logged.
- Marketplace-specific schemas stay inside connector modules.
- All seller-owned queries must be tenant-scoped.
- Prefer PostgreSQL before adding infrastructure.
- Keep files under 500 lines where practical.

## Upgrade Triggers

Only upgrade architecture when measured thresholds justify it:

- Separate worker service when sync jobs slow API p95 latency or deployment cycles.
- Redis when distributed locking or shared high-frequency cache is required.
- Managed queue when PostgreSQL jobs miss schedules or retry reliability becomes insufficient.
- Analytics database when PostgreSQL analytics measurably harms transactional workloads.
- Service split when independent scaling/deployment is proven necessary.
- Read replicas/materialized views when dashboard queries exceed acceptable latency under real seller data.
