# Marketplace Integrations

## Connector contract

Connectors expose marketplace identity, capabilities, connection validation, and supported incremental sync operations. Provider-specific response types and error vocabulary stay inside their module; only normalized orders/returns/settlements cross the boundary.

## Amazon first

The implemented Amazon India adapter uses Login with Amazon authorization/refresh tokens and the SP-API EU production endpoint. It requests read-only order data, fetches order items, excludes buyer PII, categorizes throttling/auth/transient failures, and normalizes identifiers, quantities, statuses, dates, and amounts.

Connection flow: create one-use OAuth state, redirect to Seller Central consent, exchange the callback code, encrypt the refresh token, validate health, then enqueue synchronization. A failed exchange or validation does not expose provider response bodies.

## CSV and later marketplaces

CSV is the supported fallback for Meesho and generic data. Flipkart remains P1 until official production access and seller onboarding constraints are verified. New connectors must implement fixture-based normalization, idempotency, credential isolation, pagination/cursor behavior, and rate-limit handling before registry activation.
