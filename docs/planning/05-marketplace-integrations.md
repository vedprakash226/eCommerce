# Marketplace Integrations

## Connector contract

Connectors expose marketplace identity, capabilities, connection validation, and supported incremental sync operations. Provider-specific response types and error vocabulary stay inside their module; only normalized records cross the boundary.

## First-release providers

The public marketplace catalog and connector registry contain only Flipkart and Meesho. Both expose the `ORDERS` capability; returns and settlement ingestion stay deferred until their provider contracts are implemented and verified.

The Flipkart adapter uses the official third-party OAuth authorization-code flow and read-only shipment filter. It categorizes throttling, authorization, validation, and transient failures; validates provider pagination URLs; excludes buyer PII; and normalizes orders and line items. Connection flow: create one-use OAuth state, redirect to Flipkart consent, exchange the callback code, encrypt tokens, then enqueue synchronization.

Meesho partner API details are supplied during partner onboarding rather than embedded in this repository. Configure its HTTPS base URL and orders path, then connect with the issued seller ID and access token. The adapter validates the connection before storing encrypted credentials and expects a paginated order envelope with `orders`, `nextCursor`, and `hasMore` fields. Provider-specific field mapping must be checked against the contract supplied for the production account.

CSV upload/import and all other marketplaces are intentionally outside the first release. New connectors must implement fixture-based normalization, idempotency, credential isolation, pagination/cursor behavior, and rate-limit handling before registry activation.
