import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer } from "./server.js";

describe("API health and request boundaries", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reports an unavailable database as degraded without claiming success", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const app = createServer();
    const response = await app.inject({ method: "GET", url: "/api/v1/health" });
    await app.close();

    expect(response.statusCode).toBe(503);
    expect(response.json()).toMatchObject({
      status: "degraded",
      dependencies: { database: "unavailable" },
      paidAiEnabled: false,
      paidServicesEnabled: false,
      outboundEnabled: false,
    });
  });

  it("rejects state-changing browser requests without the configured origin", async () => {
    const app = createServer();
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "owner@example.com", password: "example-password" },
    });
    await app.close();

    expect(response.statusCode).toBe(403);
    expect(response.json()).toMatchObject({ error: "Request origin is not allowed." });
  });

  it("validates login input before checking a database account", async () => {
    const app = createServer();
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      headers: { origin: "http://localhost:3001" },
      payload: { email: "not-an-email", password: "" },
    });
    await app.close();

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: "Invalid login details." });
  });
});
