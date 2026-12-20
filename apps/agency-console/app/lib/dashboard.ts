import { cookies as nextCookies } from "next/headers";
import { z } from "zod";

const metricsSchema = z.object({
  businessesDiscovered: z.number().nonnegative().optional(),
  websitesChecked: z.number().nonnegative().optional(),
  noWebsiteFound: z.number().nonnegative().optional(),
  researchReports: z.number().nonnegative().optional(),
  qualifiedLeads: z.number().nonnegative().optional(),
  outreachEligible: z.number().nonnegative().optional(),
  activeProjects: z.number().nonnegative().optional(),
  websitesDelivered: z.number().nonnegative().optional(),
  conversionRate: z.number().min(0).max(100).optional(),
});

const dashboardSchema = z.object({ metrics: metricsSchema });

export type DashboardData = z.infer<typeof dashboardSchema>;
export type DashboardResult =
  | { ok: true; data: DashboardData }
  | { ok: false; message: string; status?: number };

export async function loadDashboard(cookieHeader?: string): Promise<DashboardResult> {
  const baseUrl = process.env.AGENCY_API_URL ?? "http://127.0.0.1:4000";

  try {
    const forwardedCookies = cookieHeader ?? (await nextCookies()).toString();
    const response = await fetch(new URL("/api/v1/dashboard", baseUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
      headers: forwardedCookies ? { cookie: forwardedCookies } : undefined,
    });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: response.status === 401
          ? "Sign in to load live agency metrics. No dashboard data is shown before authentication."
          : `The agency API returned HTTP ${response.status}. Dashboard metrics are withheld.`,
      };
    }

    const parsed = dashboardSchema.safeParse(await response.json());
    if (!parsed.success) {
      return {
        ok: false,
        message: "The agency API response did not match the dashboard data contract. Metrics are withheld.",
      };
    }

    return { ok: true, data: parsed.data };
  } catch {
    return {
      ok: false,
      message: "The agency API could not be reached. Dashboard metrics are withheld rather than estimated.",
    };
  }
}
