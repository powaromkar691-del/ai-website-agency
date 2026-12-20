"use client";

import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CloudSun,
  Code2,
  Compass,
  Eye,
  EyeOff,
  Feather,
  Globe2,
  Layers3,
  LockKeyhole,
  Mail,
  MapPin,
  PanelTop,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import "./login.css";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const message = response.status === 503
          ? "PostgreSQL is not configured. Set up the database and create an owner account before signing in."
          : response.status === 401
            ? "Email or password is incorrect."
            : "Sign-in could not be completed. Check the API setup and try again.";
        setError(message);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("The agency API could not be reached. Check that the local API is running.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="agency-landing">
      <header className="landing-nav">
        <div className="landing-container nav-inner">
          <Link aria-label="AgencyOS home" className="landing-brand" href="/">
            <span className="landing-brand-icon"><Feather aria-hidden="true" size={20} fill="currentColor" /></span>
            <span>Agency<span>OS</span></span>
          </Link>
          <nav aria-label="Landing page" className="landing-links">
            <a href="#capabilities">Capabilities</a>
            <a href="#workflow">Workflow</a>
            <a href="#security">Security</a>
          </nav>
          <div className="landing-nav-actions">
            <a className="nav-login-link" href="#signin">Log in</a>
            <a className="nav-start-button" href="#signin">Open workspace <ArrowRight size={15} /></a>
          </div>
        </div>
      </header>

      <main>
        <section aria-labelledby="landing-title" className="landing-hero">
          <div aria-hidden="true" className="landing-dotgrid" />
          <div aria-hidden="true" className="landing-blob landing-blob-sky" />
          <div aria-hidden="true" className="landing-blob landing-blob-coral" />
          <div className="landing-container hero-layout">
            <div className="hero-copy">
              <div className="hero-kicker"><Sparkles size={14} /> Built for the full agency journey</div>
              <h1 id="landing-title">
                Turn a good idea into a website, <span className="hero-highlight">without the busywork.</span>
                <svg aria-hidden="true" className="hero-underline" viewBox="0 0 310 18">
                  <path d="M5 12C66 3 133 5 188 10s84 5 117-3" />
                </svg>
              </h1>
              <p className="hero-description">
                Research, plan, and produce customer-ready websites from one calm workspace. Keep evidence visible, costs controlled, and people in charge of the final decision.
              </p>
              <div className="hero-checks">
                <span><CheckCircle2 size={17} /> Evidence before estimates</span>
                <span><CheckCircle2 size={17} /> Paid AI off by default</span>
                <span><CheckCircle2 size={17} /> Approval before launch</span>
              </div>
              <div className="workflow-proof">
                <div aria-hidden="true" className="workflow-avatars">
                  <span><Compass size={15} /></span>
                  <span><Globe2 size={15} /></span>
                  <span><PanelTop size={15} /></span>
                  <span className="workflow-plus">+</span>
                </div>
                <div>
                  <strong>One workspace, end to end</strong>
                  <p>Discover <i /> Research <i /> Build <i /> Review</p>
                </div>
              </div>
            </div>

            <section aria-labelledby="signin-title" className="signin-wrap" id="signin">
              <div aria-hidden="true" className="signin-halo" />
              <div className="signin-card">
                <aside aria-label="AgencyOS product overview" className="signin-art">
                  <span aria-hidden="true" className="art-orb art-orb-large" />
                  <span aria-hidden="true" className="art-orb art-orb-small" />
                  <div className="art-topline">
                    <span className="art-mark"><Feather size={20} fill="currentColor" /></span>
                    <span className="art-label"><Sparkles size={12} /> owner-first</span>
                  </div>
                  <div aria-hidden="true" className="art-scene">
                    <span className="scene-sun" />
                    <span className="scene-cloud"><CloudSun size={45} strokeWidth={1.2} /></span>
                    <span className="scene-horizon" />
                    <span className="scene-window"><PanelTop size={28} /></span>
                  </div>
                  <div className="art-caption">
                    <span>YOUR AGENCY, IN FLOW</span>
                    <strong>From first signal to a polished launch.</strong>
                    <p>Human-led decisions. Thoughtful automation.</p>
                  </div>
                </aside>

                <div className="signin-form-side">
                  <div className="form-heading-row">
                    <div>
                      <span className="form-welcome">Welcome back <span aria-hidden="true">✦</span></span>
                      <h2 id="signin-title">Sign in</h2>
                    </div>
                    <span aria-hidden="true" className="form-lock"><LockKeyhole size={17} /></span>
                  </div>
                  <p className="form-intro">Use your workspace owner or team account.</p>
                  <p className="form-setup-link">New workspace? <a href="#setup">See owner setup</a></p>

                  <form className="landing-login-form" onSubmit={submit}>
                    <label htmlFor="login-email">Work email</label>
                    <div className="landing-input">
                      <Mail aria-hidden="true" size={17} />
                      <input
                        autoComplete="username"
                        id="login-email"
                        maxLength={254}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@studio.com"
                        required
                        type="email"
                        value={email}
                      />
                    </div>

                    <div className="password-label-row">
                      <label htmlFor="login-password">Password</label>
                      <span>Contact your workspace owner to reset it.</span>
                    </div>
                    <div className="landing-input">
                      <LockKeyhole aria-hidden="true" size={17} />
                      <input
                        autoComplete="current-password"
                        id="login-password"
                        maxLength={256}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Your password"
                        required
                        type={showPassword ? "text" : "password"}
                        value={password}
                      />
                      <button
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        aria-pressed={showPassword}
                        className="password-visibility"
                        onClick={() => setShowPassword(!showPassword)}
                        type="button"
                      >
                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>

                    {error && <p aria-live="polite" className="landing-login-error" role="alert">{error}</p>}
                    <button className="landing-submit" disabled={submitting} type="submit">
                      {submitting ? "Signing in..." : "Continue"} <ArrowRight size={17} />
                    </button>
                  </form>

                  <div className="signin-divider"><span /> <small>workspace access</small> <span /></div>
                  <p className="signin-provider-note">Social sign-in is not configured. Your password is never sent to an AI provider.</p>
                </div>
              </div>
              <div className="security-float" id="security">
                <span><ShieldCheck size={18} /></span>
                <div><strong>Private by design</strong><small>Session cookies stay HTTP-only</small></div>
              </div>
            </section>
          </div>
        </section>

        <section aria-label="Agency workflow stages" className="workflow-strip">
          <div className="landing-container">
            <p>A considered path through the work</p>
            <div className="workflow-strip-items">
              <span><Compass size={17} /> Discovery</span>
              <span><Globe2 size={17} /> Research</span>
              <span><Layers3 size={17} /> Production</span>
              <span><ShieldCheck size={17} /> Approval</span>
              <span><ArrowUpRight size={17} /> Delivery</span>
            </div>
          </div>
        </section>

        <section aria-labelledby="capabilities-title" className="capabilities-section landing-container" id="capabilities">
          <div className="section-lead">
            <span className="section-pill">A calmer way to build</span>
            <h2 id="capabilities-title">Good work deserves a thoughtful workflow.</h2>
            <p>Keep the important details close: what is known, what is inferred, and what still needs a person to decide.</p>
          </div>
          <div className="capability-grid">
            <article className="capability-card">
              <span className="capability-icon capability-sky"><Compass size={23} /></span>
              <h3>Start with real signals</h3>
              <p>Record where a business was found, catch duplicates, and keep an uncertain website status honest until sources have been checked.</p>
              <span className="capability-foot"><MapPin size={14} /> Source-aware discovery</span>
            </article>
            <article className="capability-card">
              <span className="capability-icon capability-coral"><Workflow size={23} /></span>
              <h3>Keep automation explainable</h3>
              <p>Route AI work through an explicit provider order. Paid providers stay disabled unless the owner opts in and sets a non-zero budget.</p>
              <span className="capability-foot"><ShieldCheck size={14} /> Cost-safe defaults</span>
            </article>
            <article className="capability-card">
              <span className="capability-icon capability-blue"><Code2 size={23} /></span>
              <h3>Bring people into the loop</h3>
              <p>Shape the production journey around customer requirements, reviewable previews, quality checks, and explicit approval gates.</p>
              <span className="capability-foot"><CheckCircle2 size={14} /> Human approval first</span>
            </article>
          </div>
        </section>

        <section aria-labelledby="workflow-title" className="workflow-band" id="workflow">
          <div aria-hidden="true" className="band-dotgrid" />
          <span aria-hidden="true" className="band-blob" />
          <div className="landing-container workflow-band-inner">
            <div className="workflow-band-copy">
              <span className="band-kicker"><Sparkles size={13} /> THE AGENCY WORKFLOW</span>
              <h2 id="workflow-title">Make each handoff feel considered.</h2>
              <p>Move from a sourced business record toward customer-ready work with clear states, durable history, and no invented activity.</p>
              <a className="band-link" href="#signin">Open your workspace <ArrowUpRight size={16} /></a>
            </div>
            <div aria-label="Product workflow" className="workflow-steps">
              <article className="workflow-step step-raised">
                <span className="step-icon step-icon-sky"><Compass size={19} /></span>
                <div><strong>Discover</strong><small>Source and de-duplicate</small></div>
                <span className="step-count">01</span>
              </article>
              <article className="workflow-step">
                <span className="step-icon step-icon-coral"><Globe2 size={19} /></span>
                <div><strong>Understand</strong><small>Verify, research, qualify</small></div>
                <span className="step-count">02</span>
              </article>
              <article className="workflow-step step-raised">
                <span className="step-icon step-icon-cream"><PanelTop size={19} /></span>
                <div><strong>Produce</strong><small>Specify, build, review</small></div>
                <span className="step-count">03</span>
              </article>
              <article className="workflow-step">
                <span className="step-icon step-icon-green"><ShieldCheck size={19} /></span>
                <div><strong>Deliver</strong><small>Approve, deploy, verify</small></div>
                <span className="step-count">04</span>
              </article>
            </div>
          </div>
        </section>

        <section aria-labelledby="setup-title" className="setup-section landing-container" id="setup">
          <div aria-hidden="true" className="setup-blob setup-blob-sky" />
          <div aria-hidden="true" className="setup-blob setup-blob-coral" />
          <span className="setup-brand-icon"><Feather size={21} fill="currentColor" /></span>
          <span className="section-pill">Your workspace, your rules</span>
          <h2 id="setup-title">A better website starts with a clear brief.</h2>
          <p>Set up the database and owner account first. Then explore the live dashboard without turning on paid services by surprise.</p>
          <div className="setup-actions">
            <a className="setup-primary" href="#signin">Sign in to AgencyOS <ArrowRight size={16} /></a>
            <a className="setup-secondary" href="/api/v1/health">Check system status <ArrowUpRight size={15} /></a>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container footer-main">
          <div className="footer-brand">
            <Link aria-label="AgencyOS home" className="landing-brand footer-lockup" href="/">
              <span className="landing-brand-icon"><Feather aria-hidden="true" size={18} fill="currentColor" /></span>
              <span>Agency<span>OS</span></span>
            </Link>
            <p>Thoughtful tools for the work between a first idea and a customer-ready website.</p>
          </div>
          <div className="footer-column">
            <strong>Explore</strong>
            <a href="#capabilities">Capabilities</a>
            <a href="#workflow">Workflow</a>
            <a href="#signin">Workspace sign in</a>
          </div>
          <div className="footer-column">
            <strong>Workspace</strong>
            <Link href="/">Dashboard</Link>
            <a href="/api/v1/health">System status</a>
            <a href="#setup">Owner setup</a>
          </div>
          <div className="footer-note">
            <span><LockKeyhole size={15} /> Owner-controlled access</span>
            <p>Credentials stay on your server. Paid AI and outbound messaging start disabled.</p>
          </div>
        </div>
        <div className="landing-container footer-bottom">
          <span>© 2026 AgencyOS. Built with care and honest status labels.</span>
          <span>Local preview · No customer activity is simulated</span>
        </div>
      </footer>
    </div>
  );
}
