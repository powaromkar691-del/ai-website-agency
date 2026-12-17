# Autonomous AI Website Agency

A self-hosted agency operations platform for business discovery, research, consent-aware lead management, customer websites, and verified delivery. The application is being built incrementally; only integrations that are actually configured and verified are reported as live.

## Status

The current milestone establishes the architecture, workspace conventions, and safe local-development defaults. PostgreSQL, AI provider credentials, FreeLLM, email, and hosting integrations are optional external dependencies and are not activated by default.

## Development

Prerequisites: Node.js 22 LTS or later, npm, and PostgreSQL 16 or later.

```powershell
Copy-Item .env.example .env
code .env
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Set a unique owner email and a password of at least 12 characters in the local `.env` before seeding. Replace the sample PostgreSQL URL with a database you control. The seed command refuses to overwrite an existing account. The generated owner can sign in at `http://localhost:3001/login`; the API listens on `http://localhost:4000`. The dashboard uses port 3001 so the specified FreeLLM default endpoint on port 3000 does not collide with the web server.

The web app and API are separate workspace applications. The currently implemented slices are secure login, truthful dashboard metrics, provider configuration visibility, and rate-limited OpenStreetMap business discovery. See [ARCHITECTURE.md](./ARCHITECTURE.md), [API.md](./API.md), [DATABASE.md](./DATABASE.md), [AI_PROVIDER_ROUTING.md](./AI_PROVIDER_ROUTING.md), and [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md).

Run focused checks before publishing:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
npm audit --omit=dev
```

## Safety defaults

- Paid AI and paid services are disabled unless an owner explicitly enables them.
- Outbound communication is disabled by default.
- Provider secrets are read only by the server and must never be added to source control.
- Missing business data is not treated as proof that a business has no website.
- External integrations are labelled unavailable until real credentials and connectivity are verified.
- The database health endpoint reports `503` until PostgreSQL is reachable; this is intentional.
