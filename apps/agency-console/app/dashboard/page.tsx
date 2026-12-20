import { cookies } from "next/headers";
import { DashboardOverview } from "../components/dashboard-overview";
import { WorkspaceSessionUnavailable } from "../components/session-unavailable";
import { loadDashboard } from "../lib/dashboard";
import { requireWorkspaceSession } from "../lib/session";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await requireWorkspaceSession();
  if (!session) return <WorkspaceSessionUnavailable retryHref="/" />;

  const cookieStore = await cookies();
  const result = await loadDashboard(cookieStore.toString());
  return (
    <DashboardOverview
      displayName={session.user.displayName ?? session.user.email.split("@", 1)[0]}
      result={result}
      workspaceName={session.workspaceName}
    />
  );
}
