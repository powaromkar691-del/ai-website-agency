# Northstar Studio API

Fastify API and PostgreSQL/Prisma backend for Northstar Studio. It manages workspace accounts, hashed passwords, sessions, evidence-backed agency workflows, and dashboard data.

## Windows PowerShell setup

1. Install Node.js 22 LTS and use a PostgreSQL-compatible database, such as the configured Supabase project.
2. From the repository root, configure the local API:

```powershell
Set-Location apps\agency-api
Copy-Item .env.example .env
notepad .env
```

Set `DATABASE_URL` and keep `.env` local; never commit it. `AGENCY_OWNER_EMAIL` and `AGENCY_OWNER_PASSWORD` (at least 12 characters) are optional and used only when creating the initial owner with the seed command.

3. Install and initialize:

```powershell
npm install
npm run db:generate
npm run db:migrate
npm run dev
```

Account registration in the console collects a display name and workspace name, creates an owner and workspace automatically, and shows that profile in the dashboard. `npm run db:seed` remains available for an explicit initial-owner bootstrap and refuses to overwrite an existing account.

The API listens on `http://127.0.0.1:4000`. Health is available at `/api/v1/health`. `POST /api/v1/auth/register` creates a named owner workspace, stores only a bcrypt password hash, and establishes a session. Dashboard metrics and workspace operations require a valid authenticated session and are read from PostgreSQL; an unconfigured database returns an explicit unavailable response.

Business discovery resolves submitted city names with Nominatim, rate-limits geocoding requests, caches city bounds for 24 hours, and queries OpenStreetMap's public Overpass service. The default mirror is configurable through `OVERPASS_API_URL`; `OVERPASS_FALLBACK_API_URL` is tried after timeouts or unavailable responses. Discovery creates workspace leads from the returned businesses but does not send outreach automatically.

NVIDIA NIM is already available through the provider router when configured with `NVIDIA_NIM_API_KEY` and `NVIDIA_NIM_MODEL`. Paid providers remain disabled unless `ALLOW_PAID_AI=true` and a positive `MAX_MONTHLY_SPEND` are explicitly set.

The seed command refuses to overwrite an existing owner. Provider keys are read only from environment variables and are never persisted as plaintext. `ALLOW_PAID_AI` and `ALLOW_PAID_SERVICES` default to `false`.

The installed FreeLLM process was observed on `127.0.0.1:31415`; its unauthenticated `/v1/models` endpoint returned HTTP 401. The fallback stays unavailable until its owner-provided API key and fallback model are configured locally. Its upstream capacity has not been verified.

## Checks

```powershell
npm run typecheck
npm test
```

Use the configured PostgreSQL connection for migrations and authenticated database flows. Keep all connection credentials in the ignored local `.env` file.
