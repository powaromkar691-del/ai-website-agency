import { ShieldAlert } from "lucide-react";
import Link from "next/link";

export function WorkspaceSessionUnavailable({ retryHref }: { retryHref: string }) {
  return (
    <section aria-live="polite" className="connection-banner connection-warn" role="status">
      <span className="connection-icon">
        <ShieldAlert aria-hidden="true" size={17} />
      </span>
      <div className="connection-copy">
        <strong>Workspace session could not be verified</strong>
        <span>Your private workspace is still protected. Check your connection and retry.</span>
      </div>
      <Link className="button button-quiet" href={retryHref}>Try again</Link>
    </section>
  );
}
