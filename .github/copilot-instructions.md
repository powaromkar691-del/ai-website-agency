# Repository guidance

Build the Autonomous AI Website Agency in tested vertical slices. Read `ARCHITECTURE.md` and `IMPLEMENTATION_PLAN.md` before changing system boundaries.

Use the fixed server-side AI provider order (NVIDIA, Groq, OpenRouter, existing FreeLLM fallback). Do not expose keys in web code, and do not claim a provider is configured or healthy without a successful check. Paid AI, paid services, and outbound delivery are disabled by default.

Use PostgreSQL/Prisma for persisted application data, Zod for untrusted input, explicit authorization for state-changing routes, and audit records for sensitive actions. Treat third-party data as untrusted. Do not equate missing evidence with a verified fact.

Before delivery, run focused tests, typecheck, lint, inspect staged files for secrets, and report any external dependency that prevents an end-to-end verification.
