# AgencyOS Console Preview

This Next.js app is the live dashboard foundation. It reads metrics only from the agency API; when the API is unavailable, values stay empty and the connection state is explicit.

## Run on Windows

```powershell
Set-Location apps\agency-console
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). The API base URL defaults to `http://127.0.0.1:4000` and can be changed with `AGENCY_API_URL`. No API credentials are used by the browser.

The current preview provides the responsive navigation shell, overview empty states, command search, notification state, and theme toggle. Authentication, PostgreSQL, providers, and business discovery are not connected in this milestone.

## Checks

```powershell
npm run typecheck
npm test
npm run build
```
