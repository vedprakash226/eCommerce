# MVP Scope

## Product outcome

Give one Indian ecommerce seller a single, secure view of marketplace orders, returns, settlements, product costs, estimated profit, connection health, and issues needing action.

## Included

- Email/password authentication, recovery, verification-compatible callback flow, secure sessions, and TOTP MFA.
- One seller workspace per account with strict server-derived tenancy.
- Read-only Flipkart Seller API order ingestion and connection health.
- Read-only Meesho partner API order ingestion and connection health.
- Unified order, return, settlement, product mapping, cost, profit, and dashboard experiences.
- A time-limited trial and Razorpay SaaS subscription state driven by signed webhooks.
- Audit events, notifications, rate limits, health checks, CI, and recovery guidance.

## Boundaries

The MVP does not process seller payouts, marketplace payments, refunds, customer payment instruments, or advertising. Razorpay billing pays for this SaaS only and must never create or mutate marketplace settlements. Buyer addresses, phone numbers, and email addresses are not retained.

CSV imports, additional marketplaces, a manual Product workspace, multi-user organizations, mobile apps, automated repricing, inventory automation, microservices, Kafka, Kubernetes, and ML recommendations remain outside the MVP.

## Success measures

A seller can securely onboard, connect Flipkart or Meesho, synchronize normalized orders, understand the available analytics and uncertainty, act on connection/sync issues, and see subscription access state.
