import { cookies } from "next/headers";
import { DashboardOverview } from "../components/dashboard-overview";
import { loadDashboard } from "../lib/dashboard";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const result = await loadDashboard(cookieStore.toString());
  return <DashboardOverview result={result} />;
}
