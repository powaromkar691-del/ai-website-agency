import {
  ArrowRight,
  CircleHelp,
  Database,
  ExternalLink,
  Gauge,
  Layers3,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type { DashboardResult } from "../lib/dashboard";

const metrics = [
  { key: "businessesDiscovered", label: "Businesses discovered", note: "All recorded sources" },
  { key: "noWebsiteFound", label: "No website found", note: "Checked sources only" },
  { key: "researchReports", label: "Research reports", note: "Persisted reports" },
  { key: "qualifiedLeads", label: "Qualified leads", note: "Evidence-backed scores" },
  { key: "outreachEligible", label: "Outreach eligible", note: "Current policy checks" },
  { key: "activeProjects", label: "Active projects", note: "Not archived" },
  { key: "websitesDelivered", label: "Websites delivered", note: "Verified deployments" },
  { key: "conversionRate", label: "Lead conversion", note: "From recorded outcomes", suffix: "%" },
] as const;

function formatMetric(value: number | undefined, suffix = "") {
  if (value === undefined) return "—";
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value)}${suffix}`;
}

export function DashboardOverview({
  displayName,
  result,
  workspaceName,
}: {
  displayName: string;
  result: DashboardResult;
  workspaceName: string;
}) {
  const values = result.ok ? result.data.metrics : undefined;

  return (
    <div className="dashboard-page">
      <section className="page-heading overview-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> {workspaceName}</div>
          <h1>Welcome, {displayName}<span className="heading-period">.</span></h1>
          <p>Your workspace at a glance. Metrics are shown only when returned by the connected API.</p>
        </div>
        <div className="heading-actions">
          <Link className="button button-primary" href="/discovery">
            <Sparkles size={16} /> Explore discovery
          </Link>
        </div>
      </section>

      <section aria-label="Dashboard data connection" className={`connection-banner ${result.ok ? "connection-good" : "connection-warn"}`}>
        <span className="connection-icon">
          {result.ok ? <Radio size={17} /> : <Database size={17} />}
        </span>
        <div className="connection-copy">
          <strong>
            {result.ok
              ? "Connected to the agency API"
              : result.status === 401
                ? "Sign-in required for live data"
                : "Live data is not connected"}
          </strong>
          <span>
            {result.ok
              ? "Overview figures below are returned by the configured API."
              : result.message}
          </span>
        </div>
        {!result.ok && (
          <span className="connection-badge">
            <span />
            {result.status === 401 ? "Sign in required" : result.status === 503 ? "Setup incomplete" : "API offline"}
          </span>
        )}
      </section>

      <section aria-label="Agency metrics" className="metric-grid">
        {metrics.map((metric, index) => {
          const value = values?.[metric.key];
          return (
            <article className={`metric-card metric-card-${index + 1}`} key={metric.key}>
              <div className="metric-top">
                <span className="metric-label">{metric.label}</span>
                <CircleHelp aria-label={metric.note} className="metric-help" size={14} />
              </div>
              <div className={`metric-value${value === undefined ? " metric-empty" : ""}`}>
                {formatMetric(value, "suffix" in metric ? metric.suffix : "")}
              </div>
              <div className="metric-foot">
                <span className="metric-note">{metric.note}</span>
                <span className="metric-source">API</span>
              </div>
            </article>
          );
        })}
      </section>

      <section aria-label="Agency performance" className="overview-grid">
        <article className="panel performance-panel">
          <div className="panel-header">
            <div>
              <h2>Agency performance</h2>
              <p>Recorded activity across your acquisition pipeline</p>
            </div>
            <span className="period-label">Last 30 days</span>
          </div>
          <div className="chart-placeholder">
            <div aria-hidden="true" className="chart-grid-lines">
              <span /><span /><span /><span />
            </div>
            <div className="chart-empty">
              <span className="empty-icon"><Gauge size={19} /></span>
              <strong>{result.ok ? "No activity recorded yet" : "Waiting for connected data"}</strong>
              <span>
                {result.ok
                  ? "Performance trends will appear after the API records agency events."
                  : "This chart stays empty until real agency events are available."}
              </span>
            </div>
            <div aria-hidden="true" className="chart-axis"><span>30 days ago</span><span>Today</span></div>
          </div>
          <div className="chart-legend">
            <span><i className="legend-dot legend-indigo" /> Discovered</span>
            <span><i className="legend-dot legend-blue" /> Qualified</span>
            <span><i className="legend-dot legend-green" /> Converted</span>
          </div>
        </article>

        <article className="panel funnel-panel">
          <div className="panel-header">
            <div>
              <h2>Acquisition funnel</h2>
              <p>From discovery to customer</p>
            </div>
          </div>
          <div className="funnel-list">
            {[
              ["Discovered", values?.businessesDiscovered],
              ["Websites checked", values?.websitesChecked],
              ["Qualified", values?.qualifiedLeads],
              ["Outreach eligible", values?.outreachEligible],
            ].map(([label, value], index) => (
              <div className="funnel-row" key={label as string}>
                <span className={`funnel-index funnel-index-${index + 1}`}>0{index + 1}</span>
                <span className="funnel-label">{label}</span>
                <span className={`funnel-value${typeof value !== "number" ? " muted-value" : ""}`}>
                  {typeof value === "number" ? value.toLocaleString("en-US") : "—"}
                </span>
              </div>
            ))}
          </div>
          <Link className="panel-link" href="/leads">View lead intelligence <ArrowRight size={14} /></Link>
        </article>
      </section>

      <section aria-label="Operations and activity" className="overview-grid bottom-grid">
        <article className="panel operations-panel">
          <div className="panel-header">
            <div>
              <h2>System health</h2>
              <p>Provider and workflow availability</p>
            </div>
            <span className="health-chip"><span /> Awaiting checks</span>
          </div>
          <div className="health-list">
            {[
              ["AI provider router", "Health not available"],
              ["Workflow queue", "Not connected"],
              ["Database", "Not connected"],
            ].map(([label, status]) => (
              <div className="health-row" key={label}>
                <span className="health-row-icon"><Layers3 size={15} /></span>
                <span className="health-row-name">{label}</span>
                <span className="health-row-status"><span />{status}</span>
              </div>
            ))}
          </div>
          <Link className="panel-link" href="/ai-providers">Review provider setup <ArrowRight size={14} /></Link>
        </article>

        <article className="panel activity-panel">
          <div className="panel-header">
            <div>
              <h2>Recent activity</h2>
              <p>Latest recorded agency events</p>
            </div>
            <Link aria-label="View activity log" className="icon-button subtle-icon" href="/activity">
              <ExternalLink size={15} />
            </Link>
          </div>
          <div className="activity-empty">
            <span className="empty-icon"><ShieldAlert size={18} /></span>
            <strong>No events to show</strong>
            <span>Activity appears here after authenticated users or workflows make changes.</span>
          </div>
          <Link className="panel-link" href="/activity">Open activity log <ArrowRight size={14} /></Link>
        </article>
      </section>

      <div className="dashboard-footnote">
        <span><RefreshCw size={13} /> Data is never fabricated. Empty values mean no connected, recorded data is available.</span>
        <span>Revenue is hidden until verified contract or transaction records exist.</span>
      </div>
      {!result.ok && result.status === 401 && (
        <Link className="sign-in-prompt" href="/login">Sign in to view your workspace</Link>
      )}
    </div>
  );
}
