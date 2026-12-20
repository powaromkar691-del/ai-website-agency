import { afterEach, describe, expect, it, vi } from "vitest";
import { loadDashboard } from "./dashboard";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loadDashboard", () => {
  it("withholds dashboard metrics when the API cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("connection refused")));

    await expect(loadDashboard("")).resolves.toEqual({
      ok: false,
      message: "The agency API could not be reached. Dashboard metrics are withheld rather than estimated.",
    });
  });

  it("returns metrics only when the API response matches the schema", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          metrics: {
            businessesDiscovered: 12,
            websitesChecked: 8,
            noWebsiteFound: 3,
          },
        }),
      }),
    );

    await expect(loadDashboard("")).resolves.toEqual({
      ok: true,
      data: {
        metrics: {
          businessesDiscovered: 12,
          websitesChecked: 8,
          noWebsiteFound: 3,
        },
      },
    });
  });

  it("withholds malformed API payloads instead of displaying partial values", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ metrics: { businessesDiscovered: -3 } }),
      }),
    );

    await expect(loadDashboard("")).resolves.toEqual({
      ok: false,
      message: "The agency API response did not match the dashboard data contract. Metrics are withheld.",
    });
  });

  it("distinguishes an unauthenticated session from an unavailable API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
      }),
    );

    await expect(loadDashboard("")).resolves.toEqual({
      ok: false,
      status: 401,
      message: "Sign in to load live agency metrics. No dashboard data is shown before authentication.",
    });
  });
});
