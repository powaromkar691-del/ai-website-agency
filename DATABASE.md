# Database

Persisted data uses PostgreSQL through Prisma ORM 7 and the `@prisma/adapter-pg` driver. The source schema is `packages/database/prisma/schema.prisma`; generated client files are local build output and are ignored by Git.

## Setup (PowerShell)

1. Start PostgreSQL 16 or later and create an empty database.
2. Set `DATABASE_URL`, `OWNER_EMAIL`, and a unique `OWNER_PASSWORD` (12+ characters) in local `.env`.
3. Run `npm run db:generate`, `npm run db:migrate`, and `npm run db:seed`.

The seed command creates the first owner/workspace only when the email is unused; it never replaces an existing account. `DATABASE_URL` is mandatory at runtime. Without it, health reports `503` and authenticated data operations cannot succeed.

Current schema includes workspaces, users/sessions, businesses/locations/sources, research reports, leads, outreach eligibility/suppressions, customers/projects/builds/deployments, AI usage, workflow executions, and audit logs. Sensitive actions and discovery are audited. Tenant filters are required at API query boundaries.

No local PostgreSQL server was detected during initial setup, so migrations and seed have not yet been applied or exercised against a live database.
