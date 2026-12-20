# Agency API

Fastify API and PostgreSQL/Prisma foundation for the AgencyOS console.

## Windows PowerShell setup

1. Install Node.js 22 LTS and PostgreSQL 16 or newer.
2. From the repository root, configure the local API:

```powershell
Set-Location apps\agency-api
Copy-Item .env.example .env
notepad .env
```

Set `DATABASE_URL`, `AGENCY_OWNER_EMAIL`, and a unique `AGENCY_OWNER_PASSWORD` with at least 12 characters. Keep `.env` local; never commit it.

3. Install and initialize:

```powershell
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

The API listens on `http://127.0.0.1:4000`. Health is available at `/api/v1/health`. Dashboard metrics require a valid authenticated session and are read from PostgreSQL; an unconfigured database returns an explicit unavailable response.

The seed command refuses to overwrite an existing owner. Provider keys are read only from environment variables and are never persisted as plaintext. `ALLOW_PAID_AI` and `ALLOW_PAID_SERVICES` default to `false`.

The installed FreeLLM process was observed on `127.0.0.1:31415`; its unauthenticated `/v1/models` endpoint returned HTTP 401. The fallback stays unavailable until its owner-provided API key and fallback model are configured locally. Its upstream capacity has not been verified.

## Checks

```powershell
npm run typecheck
npm test
```

Local PostgreSQL was not detected during initial setup, so database migrations and authenticated database flows require the operator to install/configure PostgreSQL before they can be exercised.
