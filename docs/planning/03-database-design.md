# Database Design

## Tenancy and identity

`User` mirrors the Supabase subject and owns exactly one `SellerProfile`. Every seller-owned table carries `seller_profile_id`; services derive it from the authenticated user. `User.status` disables all protected access. Roles default to `SELLER` and reserve an explicit administrative boundary.

## Domain model

- Connections: `Marketplace`, `MarketplaceConnection`, encrypted `MarketplaceCredential`, `SyncState`, and `OAuthState`.
- Jobs/imports: `SyncJob`, `ImportJob`, and bounded `ImportRowError` diagnostics.
- Commerce: `Product`, `MarketplaceProduct`, `ProductCost`, `Order`, `OrderItem`, `Return`, `Settlement`, and `SettlementLine`.
- Platform: `Subscription`, deduplicated `BillingWebhookEvent`, `Notification`, and `AuditLog`.

Money uses `Decimal(18,2)` in storage and integer minor units for calculations. External identifiers are uniquely constrained within their seller/marketplace boundary. Date, state, foreign-key, and cursor access paths have compound indexes defined in Prisma.

## Data rules

- Connection credentials contain only AES-256-GCM ciphertext, IV, and authentication tag.
- Orders retain analytics fields, not buyer PII.
- Sync cursors advance only after successful normalized writes.
- Raw CSV rows are not retained; errors contain row number and bounded diagnostic text.
- Billing webhook IDs are unique; marketplace settlement rows are never referenced by subscriptions.

Migrations are append-only and deployed before application rollout. Production rollback uses forward correction plus database restore for catastrophic cases.
