# AI provider routing

All agent calls must pass through the server-side `@agency/ai` router. The order is fixed:

1. NVIDIA Nemotron
2. Groq
3. OpenRouter
4. Existing FreeLLM gateway, last fallback only

Providers without both a key and model are skipped. Paid remote providers are not called unless `ALLOW_PAID_AI=true`; this defaults to false. FreeLLM is not installed, launched, or treated as a primary gateway by this application. It is considered local only when its configured URL resolves to loopback.

The router has bounded per-provider retries for transient errors, honors `Retry-After` by placing rate-limited providers in cooldown, validates the OpenAI-compatible response shape, and records usage/error metadata. The provider dashboard reports configuration, not health. A connection has not been verified until an authorized successful request occurs.

No provider credentials or upstream configuration were detected locally. The FreeLLM installer in a neighboring folder is only an installer; no running process, service, local listener, or installed application was found. Its upstream capacity must be verified by the owner before relying on it as a fallback.
