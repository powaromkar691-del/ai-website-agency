"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Building2, CheckCircle2, Clock3, FileSearch, FolderKanban, RefreshCw, ShieldCheck, Users } from "lucide-react";
import AppShell from "@/components/app-shell";
import { apiBaseUrl, apiFetch } from "@/lib/api";

type Summary = {
  generatedAt: string;
  metrics: {
    businesses: number;
    websiteOpportunities: number;
    researchReports: number;
    qualifiedLeads: number;
    eligibleContacts: number;
    activeProjects: number;
    deliveredProjects: number;
  };
};
type User = { name: string; email: string; role: string };
type Health = {
  status: string;
  dependencies: { database: "available" | "unavailable" };
  paidAiEnabled: boolean;
  paidServicesEnabled: boolean;
  outboundEnabled: boolean;
};
type ProviderSummary = { configured: boolean; enabled: boolean };

const metrics = [
  { key: "businesses", label: "Businesses discovered", icon: Building2, tone: "violet" },
  { key: "websiteOpportunities", label: "Website opportunities", icon: FileSearch, tone: "blue" },
  { key: "researchReports", label: "Research reports", icon: FileSearch, tone: "cyan" },
  { key: "qualifiedLeads", label: "Qualified leads", icon: Users, tone: "amber" },
  { key: "eligibleContacts", label: "Outreach eligible", icon: ShieldCheck, tone: "green" },
  { key: "activeProjects", label: "Active projects", icon: FolderKanban, tone: "blue" },
  { key: "deliveredProjects", label: "Verified deliveries", icon: CheckCircle2, tone: "green" },
] as const;

export default function DashboardClient() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const current = await apiFetch<{ user: User }>("/api/v1/auth/me");
      setUser(current.user);
      const [dashboard, providerResult, healthResponse] = await Promise.all([
        apiFetch<Summary>("/api/v1/dashboard/summary"),
        apiFetch<{ providers: ProviderSummary[] }>("/api/v1/providers"),
        fetch(`${apiBaseUrl}/api/v1/health`).then(async (response) => response.json() as Promise<Health>),
      ]);
      setSummary(dashboard);
      setProviders(providerResult.providers);
      setHealth(healthResponse);
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Could not load dashboard data.";
      if (message.includes("Authentication required")) {
        router.replace("/login");
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  if (!user && !error) {
    return <main className="boot-state">Checking workspace access...</main>;
  }
  if (!user && error) {
    return (
      <main className="boot-state">
        <div className="state-card">
          <span className="state-icon"><Clock3 size={20} /></span>
          <h1>Workspace unavailable</h1>
          <p>{error}</p>
          <button className="button button-secondary" onClick={() => router.replace("/login")} type="button">Return to sign in</button>
        </div>
      </main>
    );
  }

  return (
    <AppShell user={user!}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">AGENCY OVERVIEW</div>
          <h1>Good work starts with clarity.</h1>
          <p>A live view of your agency pipeline. Metrics appear as real records are created.</p>
        </div>
        <button className="button button-secondary refresh-button" disabled={loading} onClick={() => void refresh()} type="button">
          <RefreshCw className={loading ? "spin" : ""} size={15} /> Refresh
        </button>
      </div>

      {error && <div className="error-banner" role="alert">{error}</div>}

      <section className="metric-grid" aria-label="Agency metrics">
        {metrics.map(({ key, label, icon: Icon, tone }) => (
          <article className="metric-card" key={key}>
            <div className="metric-card-top">
              <span className={`metric-icon ${tone}`}><Icon size={17} /></span>
              <span className="metric-period">ALL TIME</span>
            </div>
            <div className="metric-value">{loading ? <span className="skeleton-value" /> : summary?.metrics[key] ?? "—"}</div>
            <div className="metric-label">{label}</div>
          </article>
        ))}
      </section>

      <section className="dashboard-lower">
        <article className="panel pipeline-panel">
          <div className="panel-header">
            <div><h2>Pipeline activity</h2><p>Historical activity will appear as verified events are recorded.</p></div>
            <span className="panel-icon"><ArrowUpRight size={16} /></span>
          </div>
          <div className="chart-empty">
            <div className="chart-grid-lines"><i /><i /><i /><i /></div>
            <div className="chart-empty-content">
              <div className="empty-chart-icon"><FileSearch size={19} /></div>
              <strong>No activity recorded yet</strong>
              <span>This chart uses persisted workflow events. It won’t show sample data.</span>
            </div>
          </div>
          <div className="chart-legend"><span><i className="legend-dot blue-dot" />Businesses</span><span><i className="legend-dot violet-dot" />Qualified leads</span></div>
        </article>
        <article className="panel readiness-panel">
          <div className="panel-header">
            <div><h2>System readiness</h2><p>Integration states are reported by the API.</p></div>
            <span className="ready-chip"><span />LIVE STATUS</span>
          </div>
          <div className="readiness-list">
            <div className="readiness-row"><span className="readiness-symbol database-symbol">DB</span><span className="readiness-copy"><strong>Database</strong><small>PostgreSQL connection</small></span><span className={`status-text ${health?.dependencies.database === "available" ? "status-good" : "status-unknown"}`}>{health?.dependencies.database ?? "unknown"}</span></div>
            <div className="readiness-row"><span className="readiness-symbol ai-symbol">AI</span><span className="readiness-copy"><strong>AI routing</strong><small>{providers.filter((provider) => provider.configured).length} of {providers.length || 4} providers configured</small></span><a className="row-link" href="/providers">Inspect <ArrowUpRight size={13} /></a></div>
            <div className="readiness-row"><span className="readiness-symbol work-symbol">WF</span><span className="readiness-copy"><strong>Automation</strong><small>Durable workers</small></span><span className="status-text status-unknown">Not deployed</span></div>
          </div>
          <div className="readiness-note"><ShieldCheck size={15} /><span>{health?.outboundEnabled || health?.paidServicesEnabled || health?.paidAiEnabled ? "A paid or outbound integration is enabled; verify owner authorization." : "Paid AI, paid services, and outbound delivery are disabled."}</span></div>
        </article>
      </section>
      <div className="dashboard-footer">
        <span><span className="footer-dot" />Live database metrics</span>
        {summary && <span>Updated {new Date(summary.generatedAt).toLocaleTimeString()}</span>}
      </div>
    </AppShell>
  );
}
