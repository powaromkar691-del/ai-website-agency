# API surface

The Fastify API uses JSON and is served from `/api/v1`. State-changing browser requests must carry the configured `WEB_ORIGIN`; authentication uses the HttpOnly session cookie.

## Implemented

| Route | Access | Behavior |
|---|---|---|
| `GET /health` | Public | Verifies the configured PostgreSQL connection; returns `503` when unavailable and reports disabled service controls. |
| `POST /auth/login` | Public, rate-limited | Validates credentials, creates a hashed database session, and records an audit event. |
| `GET /auth/me` | Session | Returns the current safe user profile. |
| `POST /auth/logout` | Session | Revokes the session and records an audit event. |
| `GET /dashboard/summary` | Session | Counts persisted workspace records only. |
| `GET /providers` | Session | Returns configured/model names and untested status; never returns keys. |
| `POST /discovery/search` | Session, rate-limited | Looks up OpenStreetMap listings, deduplicates per workspace/source, stores attribution, and audits the search. |

Discovery categories currently supported: restaurant, cafe, salon, clinic, retail, hotel, and professional. Search is backed by Nominatim and Overpass; provider outages return an explicit error and do not persist a false success.

Routes for outreach, websites, deployment, and workflow operations are not yet implemented. They are intentionally not represented as working features.
