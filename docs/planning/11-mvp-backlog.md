# MVP Backlog

## P0 — required before public launch

- Complete live staging Supabase email verification, recovery, TOTP, and disabled-account tests.
- Complete Flipkart production-app authorization and rate-limit/pagination validation with a consenting test seller.
- Validate the Meesho adapter mapping against the private partner contract and a consenting test seller.
- Complete Razorpay test/live webhook, checkout, cancellation, and out-of-order event validation.
- Configure production secrets, HTTPS origins, alert destination, backups, and execute a restore drill.
- Run staging smoke/accessibility checks and a representative dashboard/order load test.

## P1 — useful soon after launch

- Add verified returns and settlement capabilities for both first-release connectors.
- Email notifications honoring seller preferences.
- Exportable order/settlement/profit reports.
- Improved automatic SKU mapping and materialized dashboard aggregates when measured.
- Dedicated worker process when sync load warrants it.

## P2 — future

- Multi-user organizations and agency workspaces.
- Inventory forecasting/automation, repricing, and accounting integrations.
- Advertising analytics, warehouses, native mobile application.
- CSV import after the API-backed launch workflow has proven successful.
- Advanced anomaly/return prediction after a privacy and value review.

## Explicitly out of scope

Seller payouts, marketplace payment processing, buyer payment instruments, ERP/warehouse execution, enterprise SSO, microservices, Kubernetes, Kafka, Elasticsearch, ClickHouse, and an AI assistant.
