"use client";

import { ArrowRight, LoaderCircle, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

type Method = "GET" | "POST" | "PATCH" | "PUT";
type Values = Record<string, string>;
type Field = {
  name: string;
  label: string;
  kind?: "text" | "number" | "textarea" | "select";
  placeholder?: string;
  initial?: string;
  required?: boolean;
  min?: number;
  max?: number;
  maxLength?: number;
  options?: string[];
  help?: string;
};
type RequestSpec = { path: string; method: Method; body?: Record<string, unknown> };
type Operation = {
  id: string;
  title: string;
  description: string;
  buttonLabel: string;
  fields: Field[];
  request: (values: Values) => RequestSpec;
};
type SectionDefinition = { workflow: string; operations: Operation[] };

const field = (name: string, label: string, options: Partial<Field> = {}): Field => ({
  name,
  label,
  ...options,
});

const sections: Record<string, SectionDefinition> = {
  discovery: {
    workflow: "Search authorized map data and save sourced business records.",
    operations: [{
      id: "search",
      title: "Find businesses",
      description: "Search OpenStreetMap for named businesses in a specific city. Matches and source references are saved to this workspace.",
      buttonLabel: "Run business search",
      fields: [
        field("country", "Country", { initial: "United States", maxLength: 100, required: true }),
        field("city", "City", { placeholder: "e.g. Portland", maxLength: 100, required: true }),
        field("category", "Category", { kind: "select", initial: "restaurant", options: ["restaurant", "retail", "salon", "professional", "hospitality", "education", "services"] }),
        field("limit", "Maximum results", { kind: "number", initial: "25", min: 1, max: 50, required: true }),
      ],
      request: (values) => ({
        path: "/api/v1/discovery/search",
        method: "POST",
        body: { country: values.country, city: values.city, category: values.category, limit: Number(values.limit) },
      }),
    }],
  },
  leads: {
    workflow: "Review actual lead records and change a lead's pipeline status.",
    operations: [
      {
        id: "list",
        title: "Filter lead pipeline",
        description: "Load leads recorded for this workspace. The status filter changes which records are returned.",
        buttonLabel: "Load leads",
        fields: [field("status", "Pipeline status", { kind: "select", initial: "ALL", options: ["ALL", "NEW", "RESEARCHING", "QUALIFIED", "CONTACTED", "CUSTOMER", "DISQUALIFIED"] })],
        request: (values) => ({ path: `/api/v1/leads?limit=50${values.status && values.status !== "ALL" ? `&status=${encodeURIComponent(values.status)}` : ""}`, method: "GET" }),
      },
      {
        id: "status",
        title: "Update a lead",
        description: "Move one lead into a new pipeline state. The API records an audit event for the change.",
        buttonLabel: "Save lead status",
        fields: [
          field("leadId", "Lead ID", { placeholder: "Paste a lead ID", required: true }),
          field("status", "New status", { kind: "select", initial: "RESEARCHING", options: ["NEW", "RESEARCHING", "QUALIFIED", "CONTACTED", "CUSTOMER", "DISQUALIFIED"] }),
        ],
        request: (values) => ({ path: `/api/v1/leads/${encodeURIComponent(values.leadId)}/status`, method: "PATCH", body: { status: values.status } }),
      },
    ],
  },
  research: {
    workflow: "Create operator-authored research briefs, then review them separately from sourced facts.",
    operations: [
      {
        id: "list",
        title: "Review saved research",
        description: "Load existing briefs alongside the business they belong to.",
        buttonLabel: "Load research briefs",
        fields: [],
        request: () => ({ path: "/api/v1/research?limit=50", method: "GET" }),
      },
      {
        id: "brief",
        title: "Write a research brief",
        description: "Save a focused research brief for a discovered business. This is a draft prompt, not a claim that research has been verified.",
        buttonLabel: "Save research brief",
        fields: [
          field("businessId", "Business ID", { placeholder: "Paste a discovered business ID", required: true }),
          field("focus", "Questions to investigate", { kind: "textarea", placeholder: "What should the researcher verify?", required: true }),
        ],
        request: (values) => ({ path: "/api/v1/research", method: "POST", body: { businessId: values.businessId, focus: values.focus } }),
      },
    ],
  },
  outreach: {
    workflow: "Record outreach eligibility checks for human review; this page never sends messages.",
    operations: [
      {
        id: "history",
        title: "Review eligibility checks",
        description: "Load recorded outreach checks and their jurisdiction-specific review status.",
        buttonLabel: "Load eligibility history",
        fields: [],
        request: () => ({ path: "/api/v1/outreach/eligibility?limit=50", method: "GET" }),
      },
      {
        id: "evaluate",
        title: "Evaluate one lead",
        description: "Record the contact source, lawful-basis notes, and jurisdiction. The result always stays in review until a qualified person approves it.",
        buttonLabel: "Save for compliance review",
        fields: [
          field("leadId", "Lead ID", { placeholder: "Paste a lead ID", required: true }),
          field("jurisdiction", "Jurisdiction", { placeholder: "Country or region", required: true }),
          field("contactSource", "Contact source", { placeholder: "Where was the contact detail found?" }),
          field("lawfulBasis", "Lawful-basis notes", { placeholder: "Operator notes for review" }),
        ],
        request: (values) => ({
          path: "/api/v1/outreach/eligibility",
          method: "POST",
          body: { leadId: values.leadId, jurisdiction: values.jurisdiction, contactSource: values.contactSource, lawfulBasis: values.lawfulBasis },
        }),
      },
    ],
  },
  inbox: {
    workflow: "Review workspace notifications and acknowledge them individually.",
    operations: [
      {
        id: "refresh",
        title: "Fetch notifications",
        description: "Load unread-only or all notifications from the workspace inbox.",
        buttonLabel: "Refresh inbox",
        fields: [field("unreadOnly", "Show", { kind: "select", initial: "true", options: ["true", "false"] })],
        request: (values) => ({ path: `/api/v1/inbox?unreadOnly=${values.unreadOnly ?? "true"}&limit=50`, method: "GET" }),
      },
      {
        id: "read",
        title: "Mark a notification read",
        description: "Acknowledge one notification without changing other inbox items.",
        buttonLabel: "Mark notification read",
        fields: [field("notificationId", "Notification ID", { placeholder: "Paste a notification ID", required: true })],
        request: (values) => ({ path: `/api/v1/inbox/${encodeURIComponent(values.notificationId)}/read`, method: "PATCH" }),
      },
    ],
  },
  customers: {
    workflow: "Promote a discovered business to a customer record and review its project count.",
    operations: [
      {
        id: "list",
        title: "View customer accounts",
        description: "Load customers with their linked business details and project totals.",
        buttonLabel: "Load customers",
        fields: [],
        request: () => ({ path: "/api/v1/customers?limit=50", method: "GET" }),
      },
      {
        id: "create",
        title: "Add a customer",
        description: "Create or confirm a customer record from a business already found in this workspace.",
        buttonLabel: "Add customer",
        fields: [field("businessId", "Business ID", { placeholder: "Paste a discovered business ID", required: true })],
        request: (values) => ({ path: "/api/v1/customers", method: "POST", body: { businessId: values.businessId } }),
      },
    ],
  },
  projects: {
    workflow: "Open a website project for a customer and track its delivery status.",
    operations: [
      {
        id: "list",
        title: "Review website projects",
        description: "Load projects with customer names and deployment counts.",
        buttonLabel: "Load projects",
        fields: [],
        request: () => ({ path: "/api/v1/projects?limit=50", method: "GET" }),
      },
      {
        id: "create",
        title: "Start a website project",
        description: "Create a project in the requirements stage for an existing customer.",
        buttonLabel: "Create project",
        fields: [
          field("customerId", "Customer ID", { placeholder: "Paste a customer ID", required: true }),
          field("name", "Project name", { placeholder: "e.g. New studio website", required: true }),
        ],
        request: (values) => ({ path: "/api/v1/projects", method: "POST", body: { customerId: values.customerId, name: values.name } }),
      },
    ],
  },
  "website-studio": {
    workflow: "Generate a reviewable website blueprint for an existing project. No code is deployed from this action.",
    operations: [{
      id: "blueprint",
      title: "Draft a website blueprint",
      description: "Use the configured AI route to produce a page structure and visual direction. The result is stored as a workflow run for review.",
      buttonLabel: "Generate blueprint",
      fields: [
        field("projectId", "Project ID", { placeholder: "Paste a project ID", required: true }),
        field("brief", "Customer brief", { kind: "textarea", placeholder: "Describe goals, audience, required pages, and constraints.", required: true }),
      ],
      request: (values) => ({ path: "/api/v1/website-studio/blueprint", method: "POST", body: { projectId: values.projectId, brief: values.brief } }),
    }],
  },
  deployments: {
    workflow: "Inspect deployment records and verification state; no hosting service is configured to launch sites.",
    operations: [{
      id: "list",
      title: "Check deployment records",
      description: "Refresh recorded preview and production deployments, including their associated projects.",
      buttonLabel: "Refresh deployments",
      fields: [],
      request: () => ({ path: "/api/v1/deployments?limit=50", method: "GET" }),
    }],
  },
  analytics: {
    workflow: "Aggregate only recorded workspace activity for a selected period.",
    operations: [{
      id: "period",
      title: "Calculate activity totals",
      description: "Count businesses, leads, customers, projects, deployments, and queued workflows in the selected window.",
      buttonLabel: "Calculate totals",
      fields: [field("days", "Period in days", { kind: "number", initial: "30", min: 1, max: 365, required: true })],
      request: (values) => ({ path: `/api/v1/analytics?days=${encodeURIComponent(values.days || "30")}`, method: "GET" }),
    }],
  },
  automations: {
    workflow: "Queue named workflow runs for a worker. Queued runs are not reported as completed until a worker processes them.",
    operations: [
      {
        id: "history",
        title: "Review workflow runs",
        description: "Inspect queue state, attempts, outputs, and failures recorded by this workspace.",
        buttonLabel: "Load run history",
        fields: [],
        request: () => ({ path: "/api/v1/automations?limit=50", method: "GET" }),
      },
      {
        id: "queue",
        title: "Queue an automation",
        description: "Create one queued lead-research or website-QA job. It will remain queued until a worker is configured.",
        buttonLabel: "Queue workflow",
        fields: [
          field("workflow", "Workflow", { kind: "select", initial: "lead-research", options: ["lead-research", "website-qa"] }),
          field("targetId", "Target record ID", { placeholder: "Optional lead or project ID" }),
        ],
        request: (values) => ({ path: "/api/v1/automations", method: "POST", body: { workflow: values.workflow, targetId: values.targetId } }),
      },
    ],
  },
  "ai-providers": {
    workflow: "Inspect provider readiness or run a small test through the configured routing policy.",
    operations: [
      {
        id: "status",
        title: "Check provider readiness",
        description: "Read which providers are configured and their health state. Credentials are never returned.",
        buttonLabel: "Check providers",
        fields: [],
        request: () => ({ path: "/api/v1/providers", method: "GET" }),
      },
      {
        id: "test",
        title: "Test the AI route",
        description: "Send a short prompt through the selected provider. Paid providers remain disabled unless enabled server-side.",
        buttonLabel: "Run provider test",
        fields: [
          field("requestedProvider", "Preferred provider", { kind: "select", initial: "nvidia", options: ["nvidia", "freellm", "openrouter", "groq"] }),
          field("prompt", "Test prompt", { kind: "textarea", initial: "Return one concise sentence confirming the configured AI route is responding.", required: true }),
        ],
        request: (values) => ({
          path: "/api/v1/ai/complete",
          method: "POST",
          body: { taskType: "research", requestedProvider: values.requestedProvider, messages: [{ role: "user", content: values.prompt }] },
        }),
      },
    ],
  },
  activity: {
    workflow: "Search the audit trail of authenticated user and system actions.",
    operations: [{
      id: "load",
      title: "Load recent activity",
      description: "Fetch the latest audit events and the user identity associated with each event.",
      buttonLabel: "Refresh activity",
      fields: [field("limit", "Maximum events", { kind: "number", initial: "50", min: 1, max: 100, required: true })],
      request: (values) => ({ path: `/api/v1/activity?limit=${encodeURIComponent(values.limit || "50")}`, method: "GET" }),
    }],
  },
  settings: {
    workflow: "Load and save a narrow set of workspace preferences. Provider secrets and paid-service switches are not editable here.",
    operations: [
      {
        id: "load",
        title: "Read workspace preferences",
        description: "Load only non-secret workspace display, approval, and notification settings.",
        buttonLabel: "Load preferences",
        fields: [],
        request: () => ({ path: "/api/v1/settings", method: "GET" }),
      },
      {
        id: "timezone",
        title: "Set workspace timezone",
        description: "Save the timezone used for workspace display. This setting requires an owner or administrator session.",
        buttonLabel: "Save preference",
        fields: [field("value", "Timezone", { initial: "UTC", placeholder: "e.g. America/Los_Angeles", maxLength: 80, required: true })],
        request: (values) => ({ path: "/api/v1/settings", method: "PUT", body: { key: "workspace.timezone", value: values.value } }),
      },
      {
        id: "toggle",
        title: "Update an approval or digest control",
        description: "Change a boolean workflow or notification preference. Saving requires an owner or administrator session.",
        buttonLabel: "Save control",
        fields: [
          field("key", "Control", { kind: "select", initial: "workflow.manualApproval", options: ["workflow.manualApproval", "notifications.digestEnabled"] }),
          field("value", "Enabled", { kind: "select", initial: "true", options: ["true", "false"] }),
        ],
        request: (values) => ({ path: "/api/v1/settings", method: "PUT", body: { key: values.key, value: values.value === "true" } }),
      },
    ],
  },
};

export function SectionWorkspace({
  section,
  title,
  description,
}: {
  section: string;
  title: string;
  description: string;
}) {
  const definition = sections[section];

  if (!definition) return null;

  return (
    <div className="section-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> WORKSPACE / {section.toUpperCase()}</div>
          <h1>{title}<span className="heading-period">.</span></h1>
          <p>{description}</p>
        </div>
        <Link className="button button-quiet" href="/">
          <RefreshCw aria-hidden="true" size={14} /> Overview
        </Link>
      </div>

      <section className="section-workflow-intro">
        <strong>{definition.workflow}</strong>
        <span>Each action below uses its own authenticated API operation. Errors are shown without creating sample data.</span>
      </section>

      <div className="section-workbench-grid">
        {definition.operations.map((operation) => (
          <OperationCard key={operation.id} operation={operation} />
        ))}
      </div>
    </div>
  );
}

function OperationCard({ operation }: { operation: Operation }) {
  const [values, setValues] = useState<Values>(() => Object.fromEntries(
    operation.fields.map((item) => [item.name, item.initial ?? ""]),
  ));
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<unknown>();
  const [error, setError] = useState("");

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(undefined);
    const request = operation.request(values);
    const headers = new Headers({ accept: "application/json" });
    const csrfToken = readCookie("agency_csrf");
    if (csrfToken && request.method !== "GET") {
      headers.set("x-csrf-token", csrfToken);
    }
    if (request.body) headers.set("content-type", "application/json");

    try {
      const response = await fetch(request.path, {
        method: request.method,
        headers,
        credentials: "same-origin",
        cache: "no-store",
        body: request.body ? JSON.stringify(request.body) : undefined,
      });
      const text = response.status === 204 ? "" : await response.text();
      let payload: unknown = null;
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          payload = { message: text };
        }
      }

      if (!response.ok) {
        const code = getErrorCode(payload);
        setError(messageForError(code, response.status));
        return;
      }
      setResult(payload ?? { status: "completed" });
    } catch {
      setError("The workspace API could not be reached. No result was saved.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <article className="section-workbench-card">
      <div className="section-workbench-heading">
        <div>
          <h2>{operation.title}</h2>
          <p>
            {operation.description}
            {operation.id === "search" && (
              <> Map data &copy; <a href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">OpenStreetMap contributors</a>.</>
            )}
          </p>
        </div>
      </div>
      <form className="section-workbench-form" onSubmit={run}>
        {operation.fields.map((item) => (
          <label className={`section-workbench-field${item.kind === "textarea" ? " field-wide" : ""}`} key={item.name}>
            <span>{item.label}</span>
            {item.kind === "select" ? (
              <select
                onChange={(event) => setValues((current) => ({ ...current, [item.name]: event.target.value }))}
                required={item.required}
                value={values[item.name] ?? ""}
              >
                {item.options?.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : item.kind === "textarea" ? (
              <textarea
                maxLength={5000}
                onChange={(event) => setValues((current) => ({ ...current, [item.name]: event.target.value }))}
                placeholder={item.placeholder}
                required={item.required}
                value={values[item.name] ?? ""}
              />
            ) : (
              <input
                max={item.kind === "number" ? item.max : undefined}
                maxLength={item.kind === "number" ? undefined : item.maxLength ?? 500}
                min={item.kind === "number" ? item.min : undefined}
                onChange={(event) => setValues((current) => ({ ...current, [item.name]: event.target.value }))}
                placeholder={item.placeholder}
                required={item.required}
                type={item.kind === "number" ? "number" : "text"}
                value={values[item.name] ?? ""}
              />
            )}
            {item.help && <small>{item.help}</small>}
          </label>
        ))}
        <button className="section-workbench-submit" disabled={loading} type="submit">
          {loading ? <LoaderCircle aria-hidden="true" className="workbench-spinner" size={15} /> : <ArrowRight aria-hidden="true" size={15} />}
          {loading ? "Working..." : operation.buttonLabel}
        </button>
      </form>
      {error && <p aria-live="polite" className="section-workbench-error" role="alert">{error}</p>}
      {result !== undefined && (
        <div aria-live="polite" className="section-workbench-result">
          <div><strong>Result</strong><span>Returned by this operation</span></div>
          <pre>{JSON.stringify(result, null, 2)}</pre>
        </div>
      )}
    </article>
  );
}

function readCookie(name: string) {
  const prefix = `${name}=`;
  const entry = document.cookie.split("; ").find((cookie) => cookie.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : "";
}

function getErrorCode(payload: unknown) {
  if (typeof payload !== "object" || payload === null || !("error" in payload)) return "";
  return typeof payload.error === "string" ? payload.error : "";
}

function messageForError(code: string, status: number) {
  if (status === 401) return "Sign in to this workspace before running this action.";
  if (status === 403) return "Your workspace role does not allow this action.";
  if (status === 503 && code === "DATABASE_UNAVAILABLE") return "The database is unavailable. The request was not completed.";
  if (status === 503 && code === "AI_PROVIDERS_UNAVAILABLE") return "No configured AI provider completed this request.";
  if (code === "LOCATION_NOT_FOUND") return "No matching city was found for that country. Check the spelling and try again.";
  if (code.startsWith("GEOCODER_")) return "The city lookup service is temporarily unavailable. Try again shortly.";
  if (code === "OVERPASS_RATE_LIMITED") return "The business search service is rate-limiting requests. Wait a moment and try again.";
  if (code === "OVERPASS_TIMEOUT" || code === "OVERPASS_UNAVAILABLE") return "The business search service is temporarily unavailable. Try again shortly.";
  if (code === "OVERPASS_INVALID_RESPONSE" || code === "OVERPASS_RESPONSE_TOO_LARGE") return "The business search service returned unusable results. Try a smaller search.";
  if (status === 404) return "The selected record was not found in this workspace.";
  return code ? `The operation could not be completed (${code}).` : `The API returned HTTP ${status}.`;
}
