import { notFound } from "next/navigation";
import { WorkspaceSessionUnavailable } from "../components/session-unavailable";
import { SectionWorkspace } from "../components/section-workspace";
import { requireWorkspaceSession } from "../lib/session";

export const dynamic = "force-dynamic";

const sections: Record<string, { title: string; description: string }> = {
  discovery: {
    title: "Business discovery",
    description: "Find and verify businesses using authorized data sources.",
  },
  leads: {
    title: "Lead intelligence",
    description: "Review evidence-backed lead qualification and next actions.",
  },
  research: {
    title: "Business research",
    description: "Inspect sourced facts separately from generated suggestions.",
  },
  outreach: {
    title: "Outreach centre",
    description: "Manage eligibility, drafts, suppression and owner-controlled sending.",
  },
  inbox: {
    title: "Workspace notifications",
    description: "Review system notifications and acknowledge them individually.",
  },
  customers: {
    title: "Customers",
    description: "Manage customer profiles, requirements and project history.",
  },
  projects: {
    title: "Website projects",
    description: "Track specifications, builds, QA, approvals and delivery.",
  },
  "website-studio": {
    title: "Website studio",
    description: "Inspect website blueprints, previews, build history and QA results.",
  },
  deployments: {
    title: "Deployments",
    description: "Review verified deployment history and available rollback actions.",
  },
  analytics: {
    title: "Analytics",
    description: "Measure real recorded acquisition, production and delivery activity.",
  },
  automations: {
    title: "Automation centre",
    description: "Inspect persisted workflow runs, schedules, decisions and failures.",
  },
  "ai-providers": {
    title: "AI providers",
    description: "Monitor provider configuration and health without exposing credentials.",
  },
  activity: {
    title: "Activity log",
    description: "Search the audit trail for user actions and system events.",
  },
  settings: {
    title: "Settings",
    description: "Configure workspace, security, provider and workflow controls.",
  },
};

export default async function SectionRoute({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const page = sections[section];

  if (!page) notFound();

  const session = await requireWorkspaceSession();
  if (!session) return <WorkspaceSessionUnavailable retryHref={`/${section}`} />;

  return <SectionWorkspace section={section} title={page.title} description={page.description} />;
}
