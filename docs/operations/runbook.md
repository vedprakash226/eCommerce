# Operations Runbook

## Health and alerting

Probe `/health/live` for process liveness and `/health/ready` for database readiness. Alert on readiness failures, elevated 5xx rate, authentication/webhook signature failures, `REAUTH_REQUIRED` connections, and repeatedly failed sync jobs. Correlate safe structured logs by `x-request-id`; configure a Sentry/error sink through deployment secrets when used.

## Backup and restore

- Managed PostgreSQL: daily encrypted backup, point-in-time recovery where available, 30-day retention.
- Secrets: separately escrow Supabase/Flipkart/Meesho/Razorpay configuration and the credential encryption key in a managed secret system. Never place them in a database dump.
- Monthly staging drill: create an isolated database, restore the latest backup, apply pending migrations, run row-count/constraint checks, start the API, and verify readiness plus representative seller records.
- Record backup identifier, exact source revision, start/end time, integrity checks, and operator. Delete the isolated drill database through the provider's approved recoverable workflow.

## Deployment and rollback

Apply migrations before the compatible API. Verify health, auth, dashboard, both marketplace connections, order synchronization, and webhook staging paths before promoting the web build. For application regression, redeploy the previous compatible artifact. Do not roll back a destructive migration; ship a forward fix or restore into an isolated environment, validate, and then execute the approved recovery plan.

## Incidents

1. Limit impact: disable affected connector/billing endpoint or rotate compromised provider credentials.
2. Preserve request IDs, audit records, safe error data, deployment revision, and provider event IDs; never copy secrets into tickets.
3. Diagnose tenant scope and data integrity before replaying work.
4. Replay only idempotent jobs/events after fixing the cause.
5. Notify affected sellers when confidentiality, integrity, or availability warrants it and document corrective actions.

## Key rotation

Supabase signing keys rotate through JWKS without an API deploy. For credential encryption-key rotation, deploy dual-read/new-write support before re-encrypting each credential in a controlled migration. Razorpay webhook-secret rotation requires a coordinated provider/API window and staging signature check.
