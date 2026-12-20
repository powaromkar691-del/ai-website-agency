import { afterEach, describe, expect, it } from "vitest";
import { createDatabase } from "./database.js";
import { createServer, loginSchema, registrationSchema } from "./server.js";

const workspaceRoutes = [
  ["GET", "/api/v1/leads?limit=5"],
  ["PATCH", "/api/v1/leads/lead-id/status"],
  ["GET", "/api/v1/research?limit=5"],
  ["POST", "/api/v1/research"],
  ["GET", "/api/v1/outreach/eligibility?limit=5"],
  ["POST", "/api/v1/outreach/eligibility"],
  ["GET", "/api/v1/inbox?unreadOnly=true"],
  ["PATCH", "/api/v1/inbox/notification-id/read"],
  ["GET", "/api/v1/customers?limit=5"],
  ["POST", "/api/v1/customers"],
  ["GET", "/api/v1/projects?limit=5"],
  ["POST", "/api/v1/projects"],
  ["POST", "/api/v1/website-studio/blueprint"],
  ["GET", "/api/v1/deployments?limit=5"],
  ["GET", "/api/v1/analytics?days=30"],
  ["GET", "/api/v1/automations?limit=5"],
  ["POST", "/api/v1/automations"],
  ["GET", "/api/v1/activity?limit=5"],
  ["GET", "/api/v1/settings"],
  ["PUT", "/api/v1/settings"],
] as const;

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

  it("rejects invalid registration input before attempting database access", async () => {
    app = createServer({ database: null });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email: "not-an-email", password: "short" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: "INVALID_REGISTRATION_REQUEST" });
  });

  it("normalizes whitespace around valid emails before registration validation", () => {
    expect(registrationSchema.parse({
      displayName: "New User",
      workspaceName: "User Studio",
      email: "  New.User@example.test  ",
      password: "a-strong-password",
    }).email).toBe("new.user@example.test");
  });

  it("accepts a valid trimmed email and password when signing in", () => {
    expect(loginSchema.parse({
      email: "  Owner@example.test  ",
      password: "a-strong-password",
    }).email).toBe("owner@example.test");
  });

  it("still rejects registration passwords shorter than twelve characters", () => {
    expect(registrationSchema.safeParse({
      displayName: "New User",
      workspaceName: "User Studio",
      email: "new-user@example.test",
      password: "short",
    }).success).toBe(false);
  });

  it("does not create accounts when the database is unavailable", async () => {
    app = createServer({ database: null });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: {
        displayName: "New User",
        workspaceName: "New User Studio",
        email: "new-user@example.test",
        password: "a-strong-password-123",
      },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "DATABASE_UNAVAILABLE" });
  });

  it("reports an unreachable configured database as unavailable during login", async () => {
    app = createServer({
      database: createDatabase("postgresql://test:test@127.0.0.1:1/agency?connect_timeout=1"),
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "owner@example.test", password: "example-password" },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "DATABASE_UNAVAILABLE" });
  });

  it("returns an unauthenticated response without querying a configured database", async () => {
    app = createServer({
      database: createDatabase("postgresql://test:test@127.0.0.1:1/agency?connect_timeout=1"),
    });
    const response = await app.inject({ method: "GET", url: "/api/v1/dashboard" });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: "AUTHENTICATION_REQUIRED" });
  });

  it("reports database outages when verifying a presented session", async () => {
    app = createServer({
      database: createDatabase("postgresql://test:test@127.0.0.1:1/agency?connect_timeout=1"),
    });
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/dashboard",
      headers: { cookie: "agency_session=presented-session-token" },
    });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "DATABASE_UNAVAILABLE" });
  });

  it.each(workspaceRoutes)("registers the workspace operation %s %s", async (method, url) => {
    app = createServer({ database: null });
    const response = await app.inject({ method, url });

    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ error: "DATABASE_UNAVAILABLE" });
  });
});
