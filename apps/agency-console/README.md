# Northstar Studio Console

Northstar Studio is an AI-assisted agency operations workspace for business discovery, evidence-backed research, lead management, website production, quality review, and deployment tracking. The console reads workspace data only from the authenticated agency API.

## Run on Windows

```powershell
Set-Location apps\agency-console
npm install
npm run dev
```

Open [http://localhost:3001/login](http://localhost:3001/login). New users can create an account with a 12-character-minimum password; the API stores only a bcrypt password hash and provisions a separate workspace. Successful registration signs the user in. Dashboard and workspace routes require a valid session. The API base URL defaults to `http://127.0.0.1:4000` and can be changed with `AGENCY_API_URL`. No API credentials are used by the browser.

The console includes a responsive navigation shell, live overview, distinct workspace tools, command search, notification state, and theme toggle. Authentication and workspace data are persisted through the API and PostgreSQL. Provider availability depends on locally configured API keys and models.

## Checks

```powershell
npm run typecheck
npm test
npm run build
```
