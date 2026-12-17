"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CircleCheck, CircleDashed, Cpu, ShieldAlert } from "lucide-react";
import AppShell from "@/components/app-shell";
import { apiFetch } from "@/lib/api";

type Provider = { name: string; configured: boolean; model: string | null; status: string; enabled: boolean };
type User = { name: string; email: string; role: string };

const descriptions: Record<string, string> = {
  nvidia: "Primary provider",
  groq: "First fallback",
  openrouter: "Second fallback",
  freellm: "Final fallback · existing installation only",
};

export default function ProvidersClient() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [paidAiEnabled, setPaidAiEnabled] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [me, result] = await Promise.all([
          apiFetch<{ user: User }>("/api/v1/auth/me"),
          apiFetch<{ providers: Provider[]; paidAiEnabled: boolean }>("/api/v1/providers"),
        ]);
        setUser(me.user);
        setProviders(result.providers);
        setPaidAiEnabled(result.paidAiEnabled);
      } catch (loadError) {
        const message = loadError instanceof Error ? loadError.message : "Could not read provider configuration.";
        if (message.includes("Authentication required")) {
          router.replace("/login");
          return;
        }
        setError(message);
      }
    }
    void load();
  }, [router]);

  if (!user) {
    return <main className="boot-state">{error || "Checking provider configuration..."}</main>;
  }

  return (
    <AppShell user={user}>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CONFIGURATION</div>
          <h1>AI providers</h1>
          <p>Server-side provider order is fixed. Keys are never returned to the browser.</p>
        </div>
        <span className={`control-badge ${paidAiEnabled ? "warning" : ""}`}>
          <ShieldAlert size={14} /> Paid AI {paidAiEnabled ? "enabled" : "disabled"}
        </span>
      </div>
      {error && <div className="error-banner" role="alert">{error}</div>}
      <div className="provider-order-note"><span className="order-number">01</span><span>Requests follow the configured order. Unavailable or unconfigured providers are skipped; FreeLLM is used only as the last fallback.</span><ArrowRight size={16} /></div>
      <section className="provider-list">
        {providers.map((provider, index) => (
          <article className="provider-card" key={provider.name}>
            <div className="provider-rank">{String(index + 1).padStart(2, "0")}</div>
            <div className={`provider-logo ${provider.name}`}><Cpu size={20} /></div>
            <div className="provider-main">
              <div className="provider-name-row"><h2>{provider.name === "freellm" ? "FreeLLM gateway" : provider.name === "nvidia" ? "NVIDIA Nemotron" : provider.name[0].toUpperCase() + provider.name.slice(1)}</h2><span className={`provider-status ${provider.configured ? "configured" : "unconfigured"}`}>{provider.configured ? <CircleCheck size={13} /> : <CircleDashed size={13} />}{provider.configured ? "Configured" : "Not configured"}</span></div>
              <p>{descriptions[provider.name]}</p>
              <div className="provider-meta">
                <span>Model <strong>{provider.model ?? "—"}</strong></span>
                <span>Health <strong>{provider.status.replace("_", " ")}</strong></span>
                <span>Routing <strong>{provider.enabled ? "Available" : "Disabled"}</strong></span>
              </div>
            </div>
            <span className="provider-arrow"><ArrowRight size={16} /></span>
          </article>
        ))}
      </section>
      <div className="provider-disclaimer"><ShieldAlert size={16} /><div><strong>Availability has not been tested.</strong><p>Configured means a key and model name are present; it does not confirm connectivity, quota, commercial permission, or FreeLLM upstream capacity.</p></div></div>
      <a className="back-link" href="/dashboard"><ArrowLeft size={14} /> Back to overview</a>
    </AppShell>
  );
}
