# Testing Strategy

## Test pyramid

- Unit: money/profit rounding, reconciliation, schemas, connector normalization, credential authentication, signature validation, cursors, and error categories.
- Service/integration: tenant predicates, account state, idempotent upsert, connector credentials, OAuth state, subscription ordering, and database constraints.
- Component: accessible status text, formatting, validation messages, and mutation pending/error behavior.
- Browser/staging: signup/verification/login/MFA/recovery, onboarding, Flipkart/Meesho connection setup, order sync, dashboard, and subscription handoff/webhook.

Tests emphasize failure and authorization paths rather than a numeric coverage target. Provider integrations use recorded redacted fixtures in CI and real sandbox/staging credentials only in protected environments.

## Gates

Every pull request runs Prisma validation/migrations against PostgreSQL, ESLint including Next/Core Web Vitals, TypeScript checks, all Vitest suites, production builds, and a high-severity production dependency audit. A release additionally requires migration/restore evidence and staging smoke checks.

Live Supabase, Flipkart, Meesho, and Razorpay end-to-end checks cannot be made hermetic; they are a documented release gate requiring environment-specific credentials.
