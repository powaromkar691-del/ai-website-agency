import { afterEach, describe, expect, it, vi } from "vitest";
import { getWorkspaceSession, requireWorkspaceSession } from "./session";

vi.mock("next/headers", () => ({
  cookies: async () => ({
    has: () => true,
    toString: () => "agency_session=test-session",
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("workspace session verification", () => {
  it("returns the authenticated profile when the API confirms the session", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        user: {
          id: "user-1",
          email: "owner@example.test",
          displayName: "Studio Owner",
          role: "OWNER",
        },
        workspaceId: "workspace-1",
        workspaceName: "Owner Studio",
      }),
    }));

    await expect(requireWorkspaceSession()).resolves.toEqual({
      user: {
        id: "user-1",
        email: "owner@example.test",
        displayName: "Studio Owner",
        role: "OWNER",
      },
      workspaceName: "Owner Studio",
    });
  });

  it("fails closed without throwing when the API cannot verify a session", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connection timeout")));

    await expect(getWorkspaceSession()).resolves.toEqual({ status: "unavailable" });
    await expect(requireWorkspaceSession()).resolves.toBeNull();
  });

  it("fails closed when the session API reports a temporary outage", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
    }));

    await expect(requireWorkspaceSession()).resolves.toBeNull();
  });
});
