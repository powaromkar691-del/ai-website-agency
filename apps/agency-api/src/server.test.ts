import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "./server.js";

describe("agency API", () => {
  let app: ReturnType<typeof createServer> | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it("reports an explicitly unconfigured database without claiming it is connected", async () => {
    app = createServer({ database: null });
    const response = await app.inject({ method: "GET", url: "/api/v1/health" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok", database: "unconfigured" });
  });

  it("does not return dashboard metrics when there is no database", async () => {
    app = createServer({ database: null });
    const response = await app.inject({ method: "GET", url: "/api/v1/dashboard" });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "DATABASE_UNAVAILABLE" });
  });

  it("rejects malformed login input before attempting database access", async () => {
    app = createServer({ database: null });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "not-an-email", password: "" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "INVALID_LOGIN_REQUEST" });
  });
});
