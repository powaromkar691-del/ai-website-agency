# Architecture

## Product boundary

This is a modular monorepo for an agency operations product. The browser communicates with a Fastify API; it never receives provider credentials. PostgreSQL is the source of truth for users, businesses, research, consent, workflows, projects, and audit history. Background work is intended to run through PostgreSQL-backed pg-boss jobs, so work and retry state survive process restarts.

## Workspace layout

```text
apps/
  api/          Fastify HTTP API and authentication
  web/          Next.js App Router dashboard
  worker/       Durable workflow job handlers
packages/
  shared/       Shared validation schemas and domain types
  database/     Prisma schema and migrations
  ai/           Central provider routing and usage records
  policies/     Outreach eligibility and safety policy
```

The initial implementation favors vertical slices over empty placeholder packages. Modules are added when there is a tested consumer.

## Runtime boundaries

- **Web:** UI and same-origin API calls; no secrets or direct provider calls.
- **API:** validation, authentication, authorization, business rules, audit events, and integration adapters.
- **Worker:** asynchronous, resumable workflows; retries are bounded and each transition is recorded.
- **Database:** PostgreSQL via Prisma. Tenant/workspace identity is carried through all customer-owned records.
- **AI:** one server-side router with fixed provider order: NVIDIA, Groq, OpenRouter, then the existing FreeLLM endpoint. Providers without configured credentials are skipped. The FreeLLM adapter is not installed or started by this application.

## Security and external data

Secrets are provided through environment variables in local development and a secret manager in deployed environments. Session tokens are random, stored as hashes in the database, and delivered only through HttpOnly, SameSite cookies. All input is schema-validated. External listing and web content is untrusted; URL inspection must reject local/private address ranges and redirects into them. Outreach requires an affirmative eligibility decision and explicit owner enablement.

## Cost and production controls

`ALLOW_PAID_AI`, `ALLOW_PAID_SERVICES`, and outbound sending default to false. A configured provider is not proof of permitted production usage. The operator must confirm provider terms, quotas, and authorization. No domain purchase or paid deployment is automatic.

## Current environment findings

The workspace began empty apart from the initial README. The GitHub repository contains that same initial commit. Node.js/npm are available; no PostgreSQL command/service, FreeLLM process/service, local FreeLLM endpoint, or provider credential environment-variable names were detected. Consequently, external integrations must remain unverified until explicitly configured.
