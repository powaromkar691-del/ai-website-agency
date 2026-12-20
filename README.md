# Northstar Studio

<p align="center">
  <strong>AI-assisted agency operations, from business discovery to verified delivery.</strong>
</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#capabilities">Capabilities</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#configuration">Configuration</a> ·
  <a href="#api-reference">API reference</a> ·
  <a href="#security-and-operational-safety">Security</a>
</p>

<p align="center">
  <img alt="Node.js 22+" src="https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white">
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16-000000?logo=next.js&logoColor=white">
  <img alt="Fastify" src="https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white">
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-16%2B-4169E1?logo=postgresql&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/License-Private-lightgrey">
</p>

---

## Overview

Northstar Studio is a multi-tenant agency operations platform designed to help an agency discover potential customers, organize business intelligence, manage its pipeline, and coordinate website delivery from a single workspace.

The product is built around a simple principle: **show verified operational state, not impressive-looking simulations.** Dashboard metrics are read from persisted records, discovery results retain source attribution, provider configuration is not confused with provider health, and paid or outbound operations remain disabled by default.

The repository is a TypeScript monorepo. Its primary runnable application consists of a Next.js web console, a Fastify API, shared domain schemas, a PostgreSQL data layer, and a centralized AI provider package.

## Capabilities

### Available in the current implementation

| Area | Current behavior |
| --- | --- |
| Workspace authentication | Email/password login, bcrypt password hashing, database-backed sessions, and role-aware user records |
| Session security | Random session tokens stored as hashes and delivered through HttpOnly cookies |
| Agency dashboard | Workspace-scoped metrics sourced from PostgreSQL; empty states are explicit rather than populated with demo activity |
| Business discovery | Location/category search against OpenStreetMap using Nominatim and Overpass |
| Discovery provenance | Source URLs and source identifiers are retained; repeated source records are deduplicated per workspace |
| AI provider routing | Central server-side routing across NVIDIA, Groq, OpenRouter, and an optional FreeLLM-compatible endpoint |
| Provider safeguards | Paid AI is opt-in; bounded retries, timeout handling, rate-limit cooldowns, response validation, and usage records |
| Workspace isolation | Customer-owned data is scoped by workspace at API query boundaries |
| Auditability | Important authentication and discovery operations create audit records |

### Planned or not yet end-to-end

The data model and product direction include research reports, lead qualification, outreach eligibility, customer projects, website builds, deployments, and workflow execution. These should not be interpreted as fully operational product flows yet.

In particular, automated outreach, complete research/scoring, website generation, browser QA, production deployment adapters, and durable background-worker orchestration are not currently delivered as complete end-to-end workflows. The presence of schema models or navigation concepts does not imply that the corresponding workflow is production-ready.

## Product workflow

The intended operating lifecycle is:

1. **Discover** — find businesses in a selected location and category using public OpenStreetMap data.
2. **Verify and research** — collect evidence, preserve source references, and assess business and website information.
3. **Qualify** — organize leads and apply explicit outreach-eligibility and suppression checks.
4. **Acquire** — manage approved conversations and convert suitable prospects into customers.
5. **Produce** — capture customer requirements, create website builds, and review previews.
6. **Deliver** — deploy only after approval, then record and verify deployment status.
7. **Operate** — monitor usage, workflow execution, audit events, and system readiness.

Only the capabilities listed as available above should be treated as implemented today.

## Architecture

```text
ai-website-agency/
├── apps/
│   ├── api/                 # Fastify API (primary runtime)
│   ├── web/                 # Next.js App Router console
│   ├── agency-api/          # Additional API implementation
│   └── agency-console/      # Additional console implementation
├── packages/
│   ├── ai/                  # Provider configuration and failover router
│   ├── database/            # Prisma schema, migrations, and DB client
│   └── shared/              # Shared Zod schemas and domain types
├── .env.example
├── prisma.config.ts
├── package.json
├── ARCHITECTURE.md
├── API.md
├── DATABASE.md
├── AI_PROVIDER_ROUTING.md
├── SECURITY.md
└── IMPLEMENTATION_PLAN.md
```

The root npm workspace and root scripts target `apps/api`, `apps/web`, and the shared packages. The `apps/agency-api` and `apps/agency-console` directories contain an additional implementation track with their own package manifests; they are not included in the root `workspaces` list and are not started by the root `dev` command. Treat the root workspace as the canonical development entry point unless those tracks are deliberately consolidated.

### Runtime responsibilities

| Component | Responsibility |
| --- | --- |
| `apps/web` | Next.js UI, authenticated workspace views, and browser-side API requests |
| `apps/api` | Fastify HTTP routes, authentication, authorization, validation, discovery, and business rules |
| `packages/shared` | Shared Zod schemas, input contracts, and domain types |
| `packages/database` | Prisma 7 schema, PostgreSQL migrations, generated client, and database access |
| `packages/ai` | Provider configuration, ordered failover, timeout/retry behavior, and usage metadata |

The browser does not receive AI provider credentials. Provider calls are made by the server through the shared AI package.

### AI provider order

The router evaluates configured providers in this order:

1. NVIDIA Nemotron / NVIDIA NIM
2. Groq
3. OpenRouter
4. FreeLLM-compatible endpoint (last fallback)

A provider is considered configured only when both its API key and model are present. Configuration does not prove connectivity, quota, commercial permission, or service health. Remote providers are not called unless `ALLOW_PAID_AI=true`; a loopback provider can be treated as local. The FreeLLM endpoint is not installed or launched by this application.

See [AI provider routing](./AI_PROVIDER_ROUTING.md) for the operational details.

## Technology stack

- **Runtime:** Node.js 22+
- **Language:** TypeScript 5.9
- **Web:** Next.js 16, React 19, Tailwind CSS
- **API:** Fastify 5
- **Validation:** Zod 4
- **Database:** PostgreSQL 16+ with Prisma ORM 7 and the PostgreSQL adapter
- **AI integration:** OpenAI-compatible chat-completions adapters with centralized routing
- **Discovery data:** OpenStreetMap, Nominatim, and Overpass
- **Testing:** Vitest
- **Code quality:** ESLint and TypeScript checks

## Getting started

### Prerequisites

- Node.js 22 or later
- npm (the repository uses npm workspaces and includes a package lockfile)
- PostgreSQL 16 or later
- Git

### 1. Clone and install

```bash
git clone https://github.com/powaromkar691-del/ai-website-agency.git
cd ai-website-agency
npm install
```

### 2. Configure the environment

Create a local environment file from the example:

**PowerShell**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux**
```bash
cp .env.example .env
```

Set at least a valid `DATABASE_URL` for your PostgreSQL instance. Keep `.env` out of version control.

### 3. Prepare PostgreSQL

Create an empty database and update `DATABASE_URL` in `.env`. For example:

```dotenv
DATABASE_URL=postgresql://agency:your-password@localhost:5432/agency?schema=public
```

Then generate the Prisma client, apply migrations, and optionally seed the initial owner:

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

The seed process uses `OWNER_EMAIL` and `OWNER_PASSWORD` from the environment. Use a unique password of at least 12 characters. The seed operation is designed not to overwrite an existing owner account.

### 4. Start the application

```bash
npm run dev
```

The root development command starts both services:

| Service | Default address |
| --- | --- |
| Web console | http://localhost:3001 |
| API | http://127.0.0.1:4000 |
| API health | http://127.0.0.1:4000/api/v1/health |

Open the web console and sign in with an account created through the configured database seed. The current login screen is provisioned-account sign-in; public self-registration is not exposed by the primary web application.

> **Database requirement:** The API can start without a configured database, but authenticated database-backed features will not work. The health endpoint reports database readiness; a successful web build alone does not verify database connectivity.

## Configuration

All configuration is supplied through environment variables. The committed `.env.example` is the canonical list of supported settings.

### Core application

| Variable | Purpose | Default |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment | `development` |
| `API_HOST` | API bind address | `127.0.0.1` |
| `API_PORT` | API port | `4000` |
| `WEB_ORIGIN` | Allowed browser origin for CORS | `http://localhost:3001` |
| `NEXT_PUBLIC_API_BASE_URL` | API origin used by the browser | `http://localhost:4000` |
| `DATABASE_URL` | PostgreSQL connection string | Required for persistence |
| `SESSION_COOKIE_NAME` | Session cookie name | `agency_session` |
| `SESSION_TTL_HOURS` | Session lifetime | `24` |

### AI providers

| Provider | API key | Model |
| --- | --- | --- |
| NVIDIA | `NVIDIA_NIM_API_KEY` | `NVIDIA_NIM_MODEL` |
| Groq | `GROQ_API_KEY` | `GROQ_MODEL` |
| OpenRouter | `OPENROUTER_API_KEY` | `OPENROUTER_MODEL` |
| FreeLLM-compatible | `FREELLM_API_KEY` | `FREELLM_FALLBACK_MODEL` |

The FreeLLM-compatible endpoint can be configured with `FREELLM_BASE_URL` (default `http://localhost:3000/v1`).

| Variable | Purpose | Default |
| --- | --- | --- |
| `AI_REQUEST_TIMEOUT_MS` | Per-provider request timeout | `20000` |
| `AI_MAX_RETRIES_PER_PROVIDER` | Bounded retry count | `1` |
| `ALLOW_PAID_AI` | Permit remote paid AI providers | `false` |
| `ALLOW_PAID_SERVICES` | Permit paid external services | `false` |
| `MAX_MONTHLY_SPEND` | Configured monthly spend ceiling | `0` |

### Outbound controls

| Variable | Purpose | Default |
| --- | --- | --- |
| `OUTBOUND_ENABLED` | Enable outbound delivery | `false` |
| `OUTBOUND_DAILY_LIMIT` | Daily outbound limit | `0` |

Do not enable paid or outbound controls until provider terms, billing, legal basis, consent/eligibility, suppression handling, and operational safeguards have been reviewed.

## API reference

The primary API is JSON-based and is served under `/api/v1`.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | API and database readiness |
| `POST` | `/api/v1/auth/login` | Public, rate-limited | Create an authenticated session |
| `GET` | `/api/v1/auth/me` | Session | Return the current safe user profile |
| `POST` | `/api/v1/auth/logout` | Session | Revoke the current session |
| `GET` | `/api/v1/dashboard/summary` | Session | Return persisted workspace metrics |
| `GET` | `/api/v1/providers` | Session | Report provider configuration and routing state |
| `POST` | `/api/v1/discovery/search` | Session, rate-limited | Search and persist OpenStreetMap business listings |

Additional workspace routes are registered by the API. Consult the route implementation and [API notes](./API.md) before depending on a specific operation.

## Quality checks

Run checks from the repository root:

```bash
npm run typecheck
npm test
npm run lint
npm run build
```

Individual package and application scripts are available in their respective `package.json` files. The root test script runs the AI and API Vitest suites.

These commands validate code and build behavior; they do not replace integration testing against a real PostgreSQL database or authorized external provider accounts.

## Security and operational safety

- Passwords are stored as bcrypt hashes, never plaintext.
- Session tokens are random; only token hashes are persisted.
- Session cookies are HttpOnly and use SameSite protections.
- API inputs are validated with Zod schemas.
- Authenticated records are scoped to the active workspace.
- Rate limits apply to sensitive endpoints, including login and discovery.
- Provider credentials remain server-side and are never returned by the provider-status endpoint.
- Paid AI, paid services, and outbound delivery default to disabled.
- OpenStreetMap results are third-party data and must be independently verified before business decisions.
- A missing website in checked listing data is not proof that a business has no website.
- No customer-facing deployment should be considered complete until approval and post-deployment verification exist.

Review [SECURITY.md](./SECURITY.md) before deploying or changing security-sensitive behavior.

## Repository documentation

| Document | Description |
| --- | --- |
| [Architecture](./ARCHITECTURE.md) | Product boundaries, runtime responsibilities, and system design |
| [API](./API.md) | Implemented API surface and route status |
| [Database](./DATABASE.md) | PostgreSQL, Prisma, migrations, and seed workflow |
| [AI provider routing](./AI_PROVIDER_ROUTING.md) | Provider order, configuration, retries, and safeguards |
| [Security](./SECURITY.md) | Security assumptions and operational controls |
| [Implementation plan](./IMPLEMENTATION_PLAN.md) | Milestones, acceptance criteria, and current delivery status |
| [API application guide](./apps/api/README.md) | API-specific setup and usage, when available |
| [Web application guide](./apps/web/README.md) | Web-specific setup and usage, when available |

## Project status

Northstar Studio is under active development. The current repository contains a working foundation for authentication, workspace data, dashboard metrics, provider routing, and source-attributed business discovery. Several planned product areas remain incomplete and require further implementation, integration testing, and security review.

The implementation plan is the source of truth for milestone status. Do not treat planned features, database models, UI navigation, or provider configuration as proof of production readiness.

## Contributing

Before opening a pull request:

1. Keep changes scoped and preserve existing workspace boundaries.
2. Add or update focused tests for behavior changes.
3. Run typecheck, tests, lint, and build where applicable.
4. Update the relevant architecture/API/security documentation.
5. Never commit secrets, real customer data, or generated credentials.
6. Keep paid services and outbound actions disabled unless explicitly authorized.

## License

This repository is currently marked private in its package metadata and does not declare an open-source license. All rights are reserved unless the repository owner states otherwise.
