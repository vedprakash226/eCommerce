# Security

## Authentication and authorization

NestJS verifies Supabase JWT signature, issuer, authenticated audience/role, expiry, and subject. Remote JWKS supports asymmetric key rotation; an explicitly configured HS256 secret is only a legacy fallback. Global guards provision the local mirror, reject disabled accounts, and attach the server-derived seller workspace. Sensitive connection and subscription mutations require AAL2 when the account has a verified TOTP factor.

## Secret and request controls

- Marketplace tokens are encrypted with AES-256-GCM and connection-bound additional authenticated data.
- Authorization headers, credentials, webhook secrets, and marketplace payloads must never be logged.
- API inputs use Zod schemas; JSON and CSV sizes are bounded; CSV headers and row counts are validated.
- Razorpay signatures are verified against the raw request body with timing-safe comparison before event processing.
- Helmet, a restrictive web CSP, CORS allowlisting, request IDs, throttling, safe error envelopes, and audit records form the HTTP baseline.
- OAuth state is random, stored as a hash, expires after ten minutes, and is consumed once.

## Privacy and operations

Collect no unnecessary buyer PII. Restrict production secrets through the deployment provider, rotate credential and webhook keys under a documented maintenance window, scan dependencies in CI, and review audit/failed-job signals. A lost credential-encryption key makes stored connector credentials unrecoverable; back up the key independently from the database.

## Threat-driven tests

The required failure paths include wrong issuer/audience, disabled account, cross-tenant identifiers, ciphertext tampering, replayed OAuth state, invalid webhook signature, duplicate/out-of-order webhook, malformed/oversized CSV, and expired subscription.
