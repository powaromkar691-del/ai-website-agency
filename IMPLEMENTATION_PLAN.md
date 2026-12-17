# Implementation plan

The goal is to deliver working, testable vertical slices, not UI-only pages. Each completed milestone must pass its focused checks before it is committed or pushed.

## Milestones

1. **Foundation and safety** — workspace scripts, documentation, secret-safe defaults, lint/typecheck/test setup.
2. **Dashboard and auth** — responsive premium shell, real API health and database-backed metrics, owner/admin/operator roles, secure sessions.
3. **Database and API** — Prisma models, migrations, Fastify validation, API errors, audit trail, health/OpenAPI.
4. **AI routing** — centralized ordered failover, timeouts, bounded retries, response validation, usage/error events, no-paid defaults.
5. **Discovery and research** — policy-compliant OSM discovery, deduplication, verification evidence, research claims, explainable scores.
6. **Acquisition** — eligibility/suppression, owner-controlled sending, conversation/reply handling, customer requirements.
7. **Website production** — isolated Astro builds, previews, revision records, browser QA, customer approval.
8. **Deployment and operations** — verified adapters, deployment history, durable workflows, pause/retry controls.
9. **Final audit** — API/UI/security tests, docs, secret scan, reproducible local setup, branch push.

## Acceptance rules

- No mock metrics or simulated provider calls are presented as live activity.
- A feature is done only when the operation persists state, reports failures, and has focused tests.
- No outbound message is sent without a valid eligibility decision, suppression check, provider authorization, and owner activation.
- Production deployment requires explicit customer approval and post-deploy verification.
- Never force-push, discard existing work, commit secrets, or enable paid services without owner authorization.

## Current checkpoint

Repository inspection is complete. The selected repository is `powaromkar691-del/ai-website-agency`; the local feature branch is `feat/autonomous-ai-website-agency`. The remote currently has a single initial README commit. Local PostgreSQL and a running FreeLLM gateway were not found.

Implemented and verified locally: monorepo workspace, dark dashboard shell, login/session foundation, Prisma 7/PostgreSQL models and owner seed, truthful dashboard/provider APIs, fixed-order AI routing with cooldown handling, and OpenStreetMap discovery with source attribution, deduplication, and audit records. Focused tests, lint, typecheck, and production web build pass.

Still outstanding: a live PostgreSQL migration/seed run, real provider connectivity and FreeLLM upstream-capacity verification, research/scoring, acquisition and inbox flows, website generation/QA/deployment, durable worker scheduling, and final production security review. Do not claim an end-to-end workflow until those dependencies and slices are verified.
