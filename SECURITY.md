# Security notes

- Provider credentials are read only by the API process and never returned to the browser.
- Login input is Zod-validated; passwords use bcrypt; session tokens are random, stored as SHA-256 hashes, and delivered in HttpOnly/SameSite cookies.
- Login and discovery requests are rate-limited. State-changing browser routes enforce the configured origin.
- Database reads are scoped by workspace. Sensitive authentication and discovery actions create audit records.
- Listing-provided websites are normalized to HTTP(S) before display/storage. A listing with no website is marked uncertain, not confirmed absent.
- External OSM data is validated and source-linked. Discovery never sends outreach.
- `ALLOW_PAID_AI`, `ALLOW_PAID_SERVICES`, and `OUTBOUND_ENABLED` default to false.

This is an early development milestone, not a production security certification. Live database migrations, tenant-isolation integration tests, secure secret management, formal retention/backup controls, SSRF-safe website verification, and the remaining workflow authorization policies still need implementation and review before production use.
