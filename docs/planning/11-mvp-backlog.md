# MVP Backlog

## P0 — required before public launch

- Complete live staging Supabase email verification, recovery, TOTP, and disabled-account tests.
- Complete Amazon production-app authorization and rate-limit/pagination validation with a consenting test seller.
- Complete Razorpay test/live webhook, checkout, cancellation, and out-of-order event validation.
- Configure production secrets, HTTPS origins, alert destination, backups, and execute a restore drill.
- Run staging smoke/accessibility checks and a representative dashboard/order load test.

## P1 — useful soon after launch

- Verified official Flipkart connector and settlement/return capabilities.
- Downloadable import templates and richer row remediation.
- Email notifications honoring seller preferences.
- Exportable order/settlement/profit reports.
- Improved automatic SKU mapping and materialized dashboard aggregates when measured.
- Dedicated worker process when sync load warrants it.

## P2 — future

- Multi-user organizations and agency workspaces.
- Inventory forecasting/automation, repricing, and accounting integrations.
- Advertising analytics, warehouses, native mobile application.
- Advanced anomaly/return prediction after a privacy and value review.

## Explicitly out of scope

Seller payouts, marketplace payment processing, buyer payment instruments, ERP/warehouse execution, enterprise SSO, microservices, Kubernetes, Kafka, Elasticsearch, ClickHouse, and an AI assistant.
