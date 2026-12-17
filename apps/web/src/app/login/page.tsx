"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await apiFetch("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      router.replace("/dashboard");
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <div className="login-orbit login-orbit-one" />
      <div className="login-orbit login-orbit-two" />
      <a className="brand login-brand" href="/login">
        <span className="brand-mark"><Sparkles size={17} /></span>
        <span>agency<span className="brand-light">.os</span></span>
      </a>
      <section className="login-card">
        <div className="login-icon"><ShieldCheck size={22} /></div>
        <p className="eyebrow">PRIVATE WORKSPACE</p>
        <h1>Welcome back</h1>
        <p className="login-subtitle">Sign in to your agency workspace.</p>
        <form onSubmit={submit} className="login-form">
          <label htmlFor="email">Email address</label>
          <input
            autoComplete="username"
            id="email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            required
            type="email"
            value={email}
          />
          <div className="password-label">
            <label htmlFor="password">Password</label>
          </div>
          <input
            autoComplete="current-password"
            id="password"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
            required
            type="password"
            value={password}
          />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-primary login-submit" disabled={busy} type="submit">
            {busy ? "Signing in..." : "Sign in"}
            {!busy && <ArrowRight size={16} />}
          </button>
        </form>
        <p className="login-note">Access is provisioned by your workspace owner.</p>
      </section>
      <footer className="login-footer">Secure workspace · Credentials stay on your server</footer>
    </main>
  );
}
