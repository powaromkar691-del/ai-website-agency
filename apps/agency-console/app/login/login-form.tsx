"use client";

import {
  ArrowRight,
  ArrowUpRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ObserveMark } from "../components/observe-mark";
import "./observe.css";

const heroVideoUrl = "https://designerstephen.github.io/public-assets/videos/observe-hero.mp4";

export function LoginForm() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [displayName, setDisplayName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [offerRegistration, setOfferRegistration] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = 0.5;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) video.pause();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setOfferRegistration(false);
    if (mode === "register" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);

    try {
      const response = await fetch(`/api/v1/auth/${mode === "register" ? "register" : "login"}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(mode === "register"
          ? { displayName, workspaceName, email, password }
          : { email, password }),
      });

      if (!response.ok) {
        const message = response.status === 503
          ? "Workspace data is unavailable. Check the database connection and try again."
          : response.status === 401
            ? "Email or password is incorrect. New here? Create an account to get started."
            : response.status === 409
              ? "An account with this email already exists. Sign in instead."
              : response.status === 400 && mode === "register"
                ? "Check your name and workspace name (at least 2 characters each), email address, and password (at least 12 characters)."
                : response.status === 400
                  ? "Enter a valid email address and password."
                  : response.status === 429
                    ? "Too many attempts. Wait a moment, then try again."
                    : "The server could not complete sign-in. Please try again.";
        setError(message);
        setOfferRegistration(response.status === 401 && mode === "login");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch {
      setError("The Northstar Studio API could not be reached. Check that the local API is running.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="observe-page">
      <video
        aria-hidden="true"
        autoPlay
        className="observe-video"
        loop
        muted
        playsInline
        preload="auto"
        ref={videoRef}
        src={heroVideoUrl}
      />

      <div className="observe-content">
        <header className="observe-header">
          <nav aria-label="Primary navigation" className="observe-nav liquid-glass">
            <div className="observe-nav-start">
              <Link aria-label="Northstar Studio home" className="observe-brand" href="/">
                <ObserveMark />
                <span>Northstar Studio</span>
              </Link>
              <div className="observe-nav-links">
                <a href="#hero">Product</a>
                <Link href="/">Dashboard</Link>
                <a href="/api/v1/health">System status</a>
              </div>
            </div>
            <div className="observe-nav-actions">
              <a className="observe-login-link" href="#signin">Sign in</a>
              <a className="observe-nav-cta" href="#signin">Open workspace</a>
            </div>
          </nav>
        </header>

        <main className="observe-main" id="hero">
          <div className="observe-copy">
            <span className="observe-kicker"><span /> A clear view of the work</span>
            <h1>See the shape of the <em>work</em></h1>
            <p className="observe-subline">
              Bring prospect discovery, sourced research, lead qualification, and website delivery together in one evidence-led workspace.
            </p>
          </div>

          <section aria-labelledby="signin-title" className="observe-auth liquid-glass" id="signin">
            <div className="observe-auth-heading">
              <div>
                <span className="observe-auth-overline">{mode === "login" ? "Workspace access" : "Create your account"}</span>
                <h2 id="signin-title">{mode === "login" ? "Welcome back" : "Start your workspace"}</h2>
                <p>{mode === "login" ? "Sign in with your workspace account." : "Create a workspace with a secure password."}</p>
              </div>
              <span aria-hidden="true" className="observe-auth-mark"><ShieldCheck size={19} /></span>
            </div>

            <form className="observe-form" onSubmit={submit}>
              {mode === "register" && (
                <>
                  <label className="observe-field">
                    <span>Your name</span>
                    <span className="observe-input liquid-glass">
                      <input
                        autoComplete="name"
                        maxLength={80}
                        minLength={2}
                        onChange={(event) => setDisplayName(event.target.value)}
                        placeholder="Your name"
                        required
                        value={displayName}
                      />
                    </span>
                  </label>

                  <label className="observe-field">
                    <span>Workspace name</span>
                    <span className="observe-input liquid-glass">
                      <input
                        autoComplete="organization"
                        maxLength={100}
                        minLength={2}
                        onChange={(event) => setWorkspaceName(event.target.value)}
                        placeholder="Your studio or agency"
                        required
                        value={workspaceName}
                      />
                    </span>
                  </label>
                </>
              )}

              <label className="observe-field">
                <span>Work email</span>
                <span className="observe-input liquid-glass">
                  <Mail aria-hidden="true" size={17} />
                  <input
                    autoComplete="username"
                    id="login-email"
                    maxLength={254}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@studio.com"
                    required
                    autoCapitalize="none"
                    spellCheck={false}
                    type="email"
                    value={email}
                  />
                </span>
              </label>

              <div className="observe-field">
                <label htmlFor="login-password">{mode === "register" ? "Create password" : "Password"}</label>
                <span className="observe-input liquid-glass">
                  <LockKeyhole aria-hidden="true" size={17} />
                  <input
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    id="login-password"
                    maxLength={256}
                    minLength={mode === "register" ? 12 : 1}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={mode === "register" ? "At least 12 characters" : "Your password"}
                    required
                    type={showPassword ? "text" : "password"}
                    value={password}
                  />
                  <button
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="observe-password-toggle liquid-glass-circle"
                    onClick={() => setShowPassword(!showPassword)}
                    type="button"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </div>

              {mode === "register" && (
                <label className="observe-field">
                  <span>Confirm password</span>
                  <span className="observe-input liquid-glass">
                    <LockKeyhole aria-hidden="true" size={17} />
                    <input
                      autoComplete="new-password"
                      id="confirm-password"
                      maxLength={256}
                      minLength={12}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Enter your password again"
                      required
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                    />
                  </span>
                </label>
              )}

              {error && (
                <p aria-live="polite" className="observe-error" role="alert">
                  {error}
                  {offerRegistration && (
                    <button
                      className="observe-error-action"
                      onClick={() => {
                        setMode("register");
                        setPassword("");
                        setConfirmPassword("");
                        setError("");
                        setOfferRegistration(false);
                      }}
                      type="button"
                    >
                      Create account
                    </button>
                  )}
                </p>
              )}

              <button className="observe-submit" disabled={submitting} type="submit">
                {submitting
                  ? mode === "register" ? "Creating account..." : "Signing in..."
                  : mode === "register" ? "Create account" : "Continue to workspace"}
                <ArrowRight aria-hidden="true" size={17} />
              </button>
            </form>

            <div className="observe-auth-footer">
              <span><ShieldCheck size={14} /> Passwords are stored as secure hashes</span>
              <button
                className="observe-auth-toggle"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setPassword("");
                  setConfirmPassword("");
                  setError("");
                  setOfferRegistration(false);
                }}
                type="button"
              >
                {mode === "login" ? "New here? Create an account" : "Already registered? Sign in"}
              </button>
            </div>
          </section>

          <div aria-label="Workspace workflow" className="observe-workflow">
            <Link className="liquid-glass-circle" href="/discovery">Discover</Link>
            <span aria-hidden="true" />
            <Link className="liquid-glass-circle" href="/research">Research</Link>
            <span aria-hidden="true" />
            <Link className="liquid-glass-circle" href="/website-studio">Build</Link>
            <span aria-hidden="true" />
            <Link className="liquid-glass-circle" href="/deployments">Deliver</Link>
          </div>
        </main>

        <footer className="observe-footer">
          <span>Northstar Studio <i /> From research to delivery</span>
          <a href="/api/v1/health">System health <ArrowUpRight size={13} /></a>
        </footer>
      </div>
    </div>
  );
}
