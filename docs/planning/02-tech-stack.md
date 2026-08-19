# Technology Stack

| Concern | Choice | Rationale |
| --- | --- | --- |
| Web | Next.js 16, React 19, Tailwind CSS | Server-first authenticated UI with small interactive islands |
| API | NestJS 11 REST | Explicit module, guard, validation, and webhook boundaries |
| Language | TypeScript 5.9 | Shared static contracts across deployables |
| Database | PostgreSQL 16, Prisma 6 | Transactions, decimal money, migrations, tenant indexes |
| Identity | Supabase Auth | Password, recovery, sessions, JWT/JWKS, TOTP MFA |
| Jobs | PostgreSQL `SyncJob` table and scheduler | Durable MVP retries without Redis |
| Billing | Razorpay Subscriptions | Indian SaaS subscription provider; isolated from settlement data |
| Tests | Vitest, Testing Library | Fast domain and component verification |
| Deployment | Vercel-compatible web; container/Render-compatible API | Independent frontend/backend release and scaling |

Runtime configuration is validated at process boundaries. Public Next.js variables are treated as build-time values; secrets remain API-only.
