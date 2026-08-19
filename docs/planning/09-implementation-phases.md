# Implementation Phases

This is the acceptance record for phases 0-11. Later work may refine a phase only while preserving its security and domain invariants.

## Phase 0 — Architecture and setup

### Goal
Create a repeatable monorepo foundation and deployable empty applications.
### Why It Exists
Every vertical slice needs shared tooling, configuration, migration, and CI guarantees.
### Dependencies
Approved MVP scope and runtime choices.
### Deliverables
Workspaces, Next.js app, NestJS app, shared/db packages, lint/type/test/build scripts, environment template, CI.
### Database Changes
Prisma configuration and initial identity migration.
### Backend Changes
NestJS bootstrap, versioned API prefix, liveness/readiness endpoints, validated environment.
### Frontend Changes
Next.js shell, responsive baseline, error/loading/not-found boundaries.
### Security Considerations
No committed secrets; production fails closed on missing configuration; secure headers and bounded bodies.
### Testing Requirements
Clean install, Prisma validate/migrate, lint, typecheck, tests, and production builds in CI.
### Acceptance Criteria
`npm run verify` passes and the database/API readiness check works locally.
### Suggested Codex Tasks
0.1 scaffold workspaces; 0.2 add tooling; 0.3 add migration; 0.4 add CI; 0.5 document local setup.

## Phase 1 — Authentication and seller account

### Goal
Provide secure seller identity, account recovery, MFA, and an isolated workspace.
### Why It Exists
All commerce data and provider credentials require authenticated ownership.
### Dependencies
Phase 0 and a configured Supabase project.
### Deliverables
Signup/login/logout, email callback, recovery, TOTP enrollment/challenge, profile and notification settings.
### Database Changes
`User`, `SellerProfile`, role/status enums, one-to-one and Supabase subject uniqueness.
### Backend Changes
JWKS/legacy JWT verification, issuer/audience/role checks, account provisioning, disabled-account and AAL2 guards, profile API.
### Frontend Changes
Auth pages, protected server layout, MFA challenge, profile/security/settings pages.
### Security Considerations
Tokens stay server-side after browser authentication; tenant identity is server-derived; callback redirects are allowlisted.
### Testing Requirements
JWT failures, disabled account, own-profile authorization, validation, browser verification/recovery/MFA paths.
### Acceptance Criteria
A verified seller can authenticate/recover/enroll MFA and can access only their own active profile; AAL2 is challenged when required.
### Suggested Codex Tasks
1.1 implement Supabase SSR; 1.2 implement JWT/account guards; 1.3 profile API/UI; 1.4 recovery/MFA; 1.5 authorization tests.

## Phase 2 — Core domain and database

### Goal
Represent tenant-scoped normalized commerce and platform state.
### Why It Exists
Connectors and UI need one durable vocabulary independent of marketplace payloads.
### Dependencies
Phase 1 tenancy model.
### Deliverables
Prisma domain schema, enums, constraints, indexes, migration, shared validation contracts.
### Database Changes
Marketplace, connection, sync, product, order, return, settlement, import, notification, subscription, webhook, audit, and OAuth models.
### Backend Changes
Prisma lifecycle service and seller-context access boundary.
### Frontend Changes
Typed DTO vocabulary for subsequent pages.
### Security Considerations
Seller foreign keys on owned rows, decimal money, encrypted credential columns, no buyer PII fields.
### Testing Requirements
Prisma validation/migration and unique/index invariant tests.
### Acceptance Criteria
The schema supports all MVP domains without coupling billing to marketplace settlements.
### Suggested Codex Tasks
2.1 model connections/jobs; 2.2 commerce tables; 2.3 platform tables; 2.4 migration/index review; 2.5 shared schemas.

## Phase 3 — Connector framework

### Goal
Create a safe, provider-independent ingestion pipeline.
### Why It Exists
Provider changes must not leak into normalized services or UI.
### Dependencies
Phase 2 models.
### Deliverables
Connector interface/registry, capabilities, error categories, credential vault, sync jobs and state.
### Database Changes
Connection, credential, state/job scheduling and idempotency records.
### Backend Changes
Registry, AES-256-GCM vault, scheduled/manual job execution, retries, normalization/upsert boundary.
### Frontend Changes
Connection status and manual-sync controls.
### Security Considerations
Only connectors decrypt credentials; AAD binds ciphertext to connection; logs redact provider secrets/payloads.
### Testing Requirements
Vault round-trip/tamper, fake normalization, job idempotency, retry/error-state transitions.
### Acceptance Criteria
A connector can execute an idempotent job and update its cursor only after successful writes.
### Suggested Codex Tasks
3.1 define interface; 3.2 credential vault; 3.3 registry; 3.4 scheduler/retries; 3.5 failure tests.

## Phase 4 — Amazon marketplace

### Goal
Connect an Amazon India seller and synchronize read-only orders.
### Why It Exists
Amazon provides the first API-backed source for normalized seller analytics.
### Dependencies
Phase 3 plus an approved Amazon application.
### Deliverables
OAuth connection, token exchange/storage, health/disconnect, Orders API adapter and item normalization.
### Database Changes
Amazon marketplace seed and connection/cursor records.
### Backend Changes
One-use OAuth state, LWA refresh flow, SP-API calls, pagination, error mapping, idempotent order/item writes.
### Frontend Changes
Connect/reconnect/disconnect and health/sync experience.
### Security Considerations
AAL2 for credential mutations, no buyer PII, state replay prevention, no token exposure.
### Testing Requirements
Redacted fixtures, normalization, state expiry/replay, token/health failures, duplicate order sync.
### Acceptance Criteria
An authorized seller can connect, observe health, and synchronize normalized orders without credentials entering browser state.
### Suggested Codex Tasks
4.1 OAuth state; 4.2 token vault integration; 4.3 Orders adapter; 4.4 sync persistence; 4.5 settings UI/tests.

## Phase 5 — Unified orders

### Goal
Let sellers browse marketplace-neutral orders and details.
### Why It Exists
Normalized data becomes useful only through a fast, explainable workflow.
### Dependencies
Phases 2-4 or imported order data.
### Deliverables
Order list/detail APIs, filters, order/SKU search, cursor pagination, responsive pages.
### Database Changes
Seller/date, marketplace/date, normalized order ID, SKU, and external-key indexes.
### Backend Changes
Tenant-scoped list/detail queries and safe cursor contracts.
### Frontend Changes
Filter/search form, semantic table, status/money/date components, details and pagination.
### Security Considerations
Every lookup combines resource ID with authenticated seller ID; output excludes buyer PII.
### Testing Requirements
Filters, stable cursor, missing record, duplicate external ID, and cross-tenant denial.
### Acceptance Criteria
A seller can find and inspect only their normalized orders without provider-specific fields.
### Suggested Codex Tasks
5.1 query contracts; 5.2 list service; 5.3 detail service; 5.4 list UI; 5.5 isolation/accessibility tests.

## Phase 6 — Returns and settlements

### Goal
Show return/RTO outcomes and settlement reconciliation.
### Why It Exists
Revenue alone does not expose lost orders, fees, or payout mismatch.
### Dependencies
Phase 2 and connector/import records.
### Deliverables
Return list/summary, settlement list/detail, line-level reconciliation and status explanations.
### Database Changes
Return and settlement date/marketplace/status indexes plus unique external keys.
### Backend Changes
Tenant-scoped queries and deterministic `MATCHED`, `PENDING`, `MISMATCH`, `UNKNOWN` reconciliation.
### Frontend Changes
Returns/settlements pages, summaries, mismatch indicators, settlement detail.
### Security Considerations
Marketplace financial analytics remains read-only and isolated from SaaS billing.
### Testing Requirements
Each reconciliation state, rounding, missing order/line, filters, and tenant isolation.
### Acceptance Criteria
States are reproducible from stored amounts and visible with their uncertainty.
### Suggested Codex Tasks
6.1 return APIs; 6.2 reconciliation function; 6.3 settlement APIs; 6.4 pages; 6.5 edge-case tests.

## Phase 7 — Profit analytics

### Goal
Estimate explainable order profit from seller costs and marketplace amounts.
### Why It Exists
Seller decisions require a consistent margin signal with explicit missing inputs.
### Dependencies
Orders/items and product model.
### Deliverables
Products, manual marketplace SKU mapping, time-effective costs, profit/margin calculations and indicators.
### Database Changes
Product, mapping, and cost uniqueness/effective-date indexes; calculated order fields.
### Backend Changes
Cost/mapping mutations and integer-minor-unit recalculation.
### Frontend Changes
Product manager, cost forms, mappings, estimated profit and missing-cost cues.
### Security Considerations
Mutations are seller-scoped and validated; displayed values are explicitly estimates.
### Testing Requirements
Rounding, negative margin, quantity, fees/tax/discounts, missing/changed costs, unauthorized mapping.
### Acceptance Criteria
For complete inputs the estimate is deterministic; incomplete inputs remain clearly marked.
### Suggested Codex Tasks
7.1 money primitives; 7.2 product/cost API; 7.3 mapping; 7.4 recalculation; 7.5 UI/tests.

## Phase 8 — CSV imports

### Goal
Ingest supported order, return, and settlement files safely.
### Why It Exists
Meesho/generic workflows need an MVP path before verified API access.
### Dependencies
Normalized domain services.
### Deliverables
Upload/preview/confirm workflow, required-header templates, deduplication, row diagnostics, import history.
### Database Changes
Import job, data type, hash/status/counts, and bounded row-error records.
### Backend Changes
5 MB/10,000-row boundary, BOM/header normalization, schema parsing, idempotent writes and audit/notifications.
### Frontend Changes
Staged wizard, preview summary, confirmation, progress/result/history/detail screens.
### Security Considerations
File type/size/header/row validation, sanitized filename, no formula execution or raw-row retention.
### Testing Requirements
Valid templates, malformed/oversized files, duplicate upload, partial failures, tenant isolation.
### Acceptance Criteria
Supported CSV data normalizes idempotently and row failures are actionable without exposing raw data.
### Suggested Codex Tasks
8.1 schemas/templates; 8.2 preview parser; 8.3 confirm processors; 8.4 history UI; 8.5 adversarial tests.

## Phase 9 — Dashboard and Needs Attention

### Goal
Summarize performance and surface actionable exceptions.
### Why It Exists
Sellers need a decision surface, not only record tables.
### Dependencies
Orders, returns, settlements, profit, sync/import states.
### Deliverables
Revenue/order/profit/return KPIs, trend, recent orders, connection health, notifications and reconciliation issues.
### Database Changes
Existing indexed domain records; notification rows for durable attention items.
### Backend Changes
Tenant-scoped aggregate queries with bounded time range and safe parameterization.
### Frontend Changes
Responsive KPI cards, accessible trend, Needs Attention, connections and recent orders.
### Security Considerations
No client token serialization; server-only API DAL; aggregates retain tenant predicates.
### Testing Requirements
Empty/partial data, date boundaries, aggregate accuracy, issue links, render accessibility.
### Acceptance Criteria
The dashboard truthfully reports supported KPIs and links each issue to a corrective workflow.
### Suggested Codex Tasks
9.1 aggregate query; 9.2 notification rules; 9.3 KPI/trend UI; 9.4 attention/health UI; 9.5 tests.

## Phase 10 — Subscription

### Goal
Manage trial and paid access through Razorpay without trusting browser state.
### Why It Exists
The product needs a bounded SaaS entitlement model before launch.
### Dependencies
Seller profile and authenticated API.
### Deliverables
Seven-day trial, checkout/cancel, subscription settings, signed webhook processing, route entitlement guard.
### Database Changes
Subscription lifecycle timestamps/provider IDs and unique webhook-event deduplication.
### Backend Changes
Provider checkout, raw-body HMAC verification, idempotent/out-of-order event handling, guarded product routes.
### Frontend Changes
Plan/trial/status display and checkout/cancel handoff.
### Security Considerations
Only verified webhooks activate paid status; AAL2 guards sensitive billing mutations; billing never writes settlements.
### Testing Requirements
Signature failure, duplicate/older event, trial expiry, cancel, inactive access, billing/settlement separation.
### Acceptance Criteria
Server-derived entitlement changes correctly and marketplace financial data remains independent.
### Suggested Codex Tasks
10.1 trial model; 10.2 checkout/cancel; 10.3 webhook; 10.4 access guard; 10.5 UI/security tests.

## Phase 11 — Production readiness

### Goal
Make the verified MVP deployable, observable, recoverable, and supportable.
### Why It Exists
Feature completion is not sufficient for safe production operation.
### Dependencies
Phases 0-10 complete in staging.
### Deliverables
CI/release gate, container/provider configuration, logs/request IDs, health/rate limits, backup/restore and incident runbooks.
### Database Changes
Migration deployment procedure, backup schedule, restore drill and retention policy.
### Backend Changes
Readiness, graceful shutdown, safe errors, audit signals, dependency scanning and optional Sentry DSN integration point.
### Frontend Changes
Security headers/CSP, global failure states, accessibility and responsive validation.
### Security Considerations
Production secret isolation, HTTPS origins, key rotation, vulnerability review, least privilege and incident response.
### Testing Requirements
Full verify gate, staging smoke/E2E, webhook and provider sandbox checks, light load test, backup restore exercise.
### Acceptance Criteria
Exact-source CI is green; staging checks pass; migration/recovery and external-credential checks have named evidence owners.
### Suggested Codex Tasks
11.1 harden HTTP/runtime; 11.2 CI/deploy config; 11.3 runbook; 11.4 staging/E2E/load checks; 11.5 security/release receipt.
