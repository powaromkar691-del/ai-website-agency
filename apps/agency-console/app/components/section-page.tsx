import { ArrowLeft, ArrowRight, CircleDashed, Database, ShieldCheck } from "lucide-react";
import Link from "next/link";

export function SectionPage({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="section-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> WORKSPACE</div>
          <h1>{title}<span className="heading-period">.</span></h1>
          <p>{description}</p>
        </div>
        <Link className="button button-quiet" href="/">
          <ArrowLeft size={15} /> Overview
        </Link>
      </div>

      <section className="section-intro-panel">
        <div className="section-intro-icon"><CircleDashed size={23} strokeWidth={1.6} /></div>
        <div className="section-intro-copy">
          <span className="section-status"><span /> NOT CONNECTED</span>
          <h2>This workspace is ready for live data.</h2>
          <p>
            This page is part of the working navigation shell. Its records and actions will be enabled
            when the authenticated API and persistent database are connected. No sample records are
            shown as real agency activity.
          </p>
          <div className="section-prerequisites">
            <span><Database size={15} /> API and database connection</span>
            <span><ShieldCheck size={15} /> Authenticated workspace access</span>
          </div>
          <Link className="section-setup-link" href="/settings">
            Review setup status <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <div className="section-honesty-note">
        <span className="status-dot status-unknown" />
        Empty state — no records or external integrations are being simulated.
      </div>
    </div>
  );
}
