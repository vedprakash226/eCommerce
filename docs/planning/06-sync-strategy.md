# Synchronization Strategy

## Flow

```text
schedule/manual trigger -> SyncJob claim -> connector fetch -> validate/normalize
  -> transactional idempotent upsert -> cursor advance -> notification/audit
```

The API scheduler scans due active connections and claims PostgreSQL jobs. Orders run on a two-hour baseline; manual sync uses the same pipeline. Cursor and success timestamps advance only after data writes succeed.

## Reliability

External order keys and job idempotency keys prevent duplicates. Transient failures use bounded exponential backoff. Authentication failures mark a connection `RECONNECT_REQUIRED`; validation failures stop the affected payload; permanent failures require operator/seller action. A worker records category and a safe message, never tokens or full external payloads.

## Concurrency and observability

Atomic status transitions prevent two schedulers from executing one job. Connection status, last success, last failure, attempts, and notification state feed the dashboard. PostgreSQL remains the job store until measured throughput, scheduling delay, or lock contention justifies a managed queue.
