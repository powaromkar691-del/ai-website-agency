"use client";

import {
  Activity,
  Bot,
  BriefcaseBusiness,
  Building2,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronLeft,
  Command,
  Compass,
  FileSearch,
  FolderKanban,
  Globe2,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings2,
  ShieldCheck,
  Sun,
  UsersRound,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ObserveMark } from "./observe-mark";

type NavItem = { label: string; href: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };
type ConnectionLabel =
  | "Checking API connection"
  | "Database not configured"
  | "Database unavailable"
  | "API and database connected"
  | "API unavailable"
  | "Invalid API health response";

const overview: NavItem = { label: "Overview", href: "/", icon: LayoutDashboard };
const groups: NavGroup[] = [
  {
    label: "Intelligence",
    items: [
      { label: "Discovery", href: "/discovery", icon: Compass },
      { label: "Leads", href: "/leads", icon: UsersRound },
      { label: "Research", href: "/research", icon: FileSearch },
    ],
  },
  {
    label: "Relationships",
    items: [
      { label: "Outreach", href: "/outreach", icon: Globe2 },
      { label: "Inbox", href: "/inbox", icon: Inbox },
      { label: "Customers", href: "/customers", icon: Building2 },
    ],
  },
  {
    label: "Production",
    items: [
      { label: "Projects", href: "/projects", icon: FolderKanban },
      { label: "Website studio", href: "/website-studio", icon: BriefcaseBusiness },
      { label: "Deployments", href: "/deployments", icon: ShieldCheck },
    ],
  },
  {
    label: "Operations",
    items: [
      { label: "Analytics", href: "/analytics", icon: ChartNoAxesCombined },
      { label: "Automations", href: "/automations", icon: Workflow },
      { label: "AI providers", href: "/ai-providers", icon: Bot },
      { label: "Activity", href: "/activity", icon: Activity },
      { label: "Settings", href: "/settings", icon: Settings2 },
    ],
  },
];

export function AgencyShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [lightTheme, setLightTheme] = useState(false);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountName, setAccountName] = useState("");
  const [workspaceName, setWorkspaceName] = useState("Agency workspace");
  const [profileError, setProfileError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [connectionLabel, setConnectionLabel] = useState<ConnectionLabel>("Checking API connection");
  const searchRef = useRef<HTMLInputElement>(null);

  const allItems = useMemo(() => [overview, ...groups.flatMap((group) => group.items)], []);
  const searchResults = allItems.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase()),
  );

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
      if (event.key === "Escape") {
        setCommandOpen(false);
        setNotificationsOpen(false);
        setWorkspaceOpen(false);
        setProfileOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    if (commandOpen) searchRef.current?.focus();
    else setQuery("");
  }, [commandOpen]);

  useEffect(() => {
    if (pathname === "/login") return;
    const controller = new AbortController();

    fetch("/api/v1/health", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (isHealthPayload(payload) && payload.database === "unavailable") {
          setConnectionLabel("Database unavailable");
        } else if (!response.ok) {
          setConnectionLabel("API unavailable");
        } else if (isHealthPayload(payload) && payload.database === "connected") {
          setConnectionLabel("API and database connected");
        } else if (isHealthPayload(payload) && payload.database === "unconfigured") {
          setConnectionLabel("Database not configured");
        } else {
          setConnectionLabel("Invalid API health response");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setConnectionLabel("API unavailable");
      });

    return () => controller.abort();
  }, [pathname]);

  useEffect(() => {
    if (pathname === "/login") return;
    const controller = new AbortController();

    fetch("/api/v1/auth/me", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok) {
          setAccountEmail("Session could not be verified");
          return;
        }
        const payload: unknown = await response.json();
        if (isSessionPayload(payload)) {
          setAccountEmail(payload.user.email);
          setAccountName(payload.user.displayName?.trim() || payload.user.email.split("@", 1)[0]);
          setWorkspaceName(payload.workspaceName);
        } else {
          setAccountEmail("Session could not be verified");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setAccountEmail("Session could not be verified");
      });

    return () => controller.abort();
  }, [pathname, router]);

  async function signOut() {
    setProfileError("");
    const csrfToken = readCookie("agency_csrf");
    if (!csrfToken) {
      setProfileError("Refresh the page and try signing out again.");
      return;
    }

    setSigningOut(true);
    try {
      const response = await fetch("/api/v1/auth/logout", {
        method: "POST",
        headers: { "x-csrf-token": csrfToken },
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        setProfileError("Sign out could not be completed. Please try again.");
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setProfileError("The agency API could not be reached. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  function toggleTheme() {
    const next = !lightTheme;
    setLightTheme(next);
    document.documentElement.dataset.theme = next ? "light" : "dark";
  }

  function isActive(href: string) {
    return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderLink(item: NavItem) {
    const Icon = item.icon;
    return (
      <Link
        aria-current={isActive(item.href) ? "page" : undefined}
        className={`nav-link${isActive(item.href) ? " is-active" : ""}`}
        href={item.href}
        key={item.href}
        onClick={() => setMobileOpen(false)}
        title={collapsed ? item.label : undefined}
      >
        <Icon aria-hidden="true" size={17} strokeWidth={1.8} />
        <span className="nav-label">{item.label}</span>
      </Link>
    );
  }

  if (pathname === "/login") {
    return <div className="login-shell">{children}</div>;
  }

  return (
    <div className={`app-frame${collapsed ? " sidebar-collapsed" : ""}`}>
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="mobile-scrim"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}
      <aside className={`sidebar${mobileOpen ? " mobile-open" : ""}`}>
        <div className="brand-row">
          <Link aria-label="Northstar Studio overview" className="brand-mark" href="/">
            <span className="brand-glyph"><ObserveMark /></span>
            <span className="brand-name">Northstar <span>Studio</span></span>
          </Link>
          <button
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="icon-button collapse-button"
            onClick={() => setCollapsed(!collapsed)}
            type="button"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            aria-label="Close navigation"
            className="icon-button mobile-close"
            onClick={() => setMobileOpen(false)}
            type="button"
          >
            <X size={18} />
          </button>
        </div>

        <button
          aria-expanded={workspaceOpen}
          className="workspace-switcher"
          onClick={() => setWorkspaceOpen(!workspaceOpen)}
          type="button"
        >
          <span className="workspace-avatar">{getInitials(workspaceName, 1)}</span>
          <span className="workspace-copy">
            <strong>{workspaceName}</strong>
            <small>{accountEmail || "Signed-in account"}</small>
          </span>
          <ChevronDown aria-hidden="true" className="workspace-chevron" size={15} />
        </button>
        {workspaceOpen && (
          <div className="workspace-menu">
            <strong>{workspaceName}</strong>
            <span>Signed in as {accountName || "your workspace account"}{accountEmail ? ` (${accountEmail})` : ""}.</span>
          </div>
        )}

        <nav aria-label="Main navigation" className="main-nav">
          {renderLink(overview)}
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map(renderLink)}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className={`status-dot ${connectionLabel === "API and database connected" ? "status-connected" : "status-unknown"}`} />
            <span className="nav-label">{connectionLabel}</span>
          </div>
          <button className="sidebar-help" onClick={() => setCommandOpen(true)} type="button">
            <Command aria-hidden="true" size={16} />
            <span className="nav-label">Quick navigation</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="sidebar-account">
            <span className="account-avatar">{getInitials(accountName)}</span>
            <span className="account-copy">
              <strong>{accountName || "Signed-in account"}</strong>
              <small>{accountEmail || "Active session"}</small>
            </span>
          </div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              aria-label="Open navigation"
              className="icon-button mobile-menu"
              onClick={() => setMobileOpen(true)}
              type="button"
            >
              <Menu size={19} />
            </button>
            <div className="breadcrumb">
              <span>Northstar Studio</span>
              <span className="breadcrumb-slash">/</span>
              <strong>{allItems.find((item) => isActive(item.href))?.label ?? "Overview"}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <button
              aria-label="Search pages and workspaces"
              className="global-search"
              onClick={() => setCommandOpen(true)}
              type="button"
            >
              <Search aria-hidden="true" size={15} />
              <span>Search anything</span>
              <kbd>⌘ K</kbd>
            </button>
            <span className="topbar-divider" />
            <div className="action-wrap">
              <button
                aria-expanded={notificationsOpen}
                aria-label="Notifications"
                className="icon-button notification-button"
                onClick={() => {
                  setNotificationsOpen(!notificationsOpen);
                  setProfileOpen(false);
                  setWorkspaceOpen(false);
                }}
                type="button"
              >
                <Activity size={17} />
              </button>
              {notificationsOpen && (
                <div className="popover notification-popover">
                  <div className="popover-heading">Notifications</div>
                  <div className="popover-empty">
                    <span className="popover-empty-icon"><Activity size={17} /></span>
                    <strong>No activity yet</strong>
                    <span>Notifications will appear when connected workflows record events.</span>
                  </div>
                </div>
              )}
            </div>
            <button
              aria-label={`Switch to ${lightTheme ? "dark" : "light"} theme`}
              className="icon-button theme-button"
              onClick={toggleTheme}
              type="button"
            >
              {lightTheme ? <Moon size={17} /> : <Sun size={17} />}
            </button>
            <button
              aria-expanded={profileOpen}
              aria-label="Workspace profile"
              className="profile-button"
              onClick={() => {
                setProfileOpen(!profileOpen);
                setNotificationsOpen(false);
                setWorkspaceOpen(false);
              }}
              type="button"
            >
              <span className="profile-avatar">{getInitials(accountName, 1)}</span>
              <ChevronDown aria-hidden="true" size={14} />
            </button>
          </div>
          {profileOpen && (
            <div className="popover profile-popover">
              <div className="popover-heading">{accountName || "Workspace account"}</div>
              <p>{accountEmail || "Signed-in workspace"}</p>
              <span className="profile-note">{workspaceName}</span>
              {profileError && <p aria-live="polite" className="profile-error" role="alert">{profileError}</p>}
              <button
                className="profile-login-link"
                disabled={signingOut}
                onClick={signOut}
                type="button"
              >
                <LogOut aria-hidden="true" size={14} />
                {signingOut ? "Signing out..." : "Sign out"}
              </button>
            </div>
          )}
        </header>

        <main className="page-content">{children}</main>
      </div>

      {commandOpen && (
        <div
          aria-label="Command palette"
          aria-modal="true"
          className="command-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCommandOpen(false);
          }}
          role="dialog"
        >
          <div className="command-dialog">
            <div className="command-input-row">
              <Search aria-hidden="true" size={18} />
              <input
                aria-label="Search pages"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search pages and workspaces..."
                ref={searchRef}
                value={query}
              />
              <button
                aria-label="Close command palette"
                className="command-close"
                onClick={() => setCommandOpen(false)}
                type="button"
              >
                Esc
              </button>
            </div>
            <p className="command-caption">NAVIGATION</p>
            <div className="command-results">
              {searchResults.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    className="command-result"
                    href={item.href}
                    key={item.href}
                    onClick={() => setCommandOpen(false)}
                  >
                    <Icon aria-hidden="true" size={16} />
                    <span>{item.label}</span>
                    <span className="command-enter">↵</span>
                  </Link>
                );
              })}
              {searchResults.length === 0 && (
                <p className="command-no-results">No matching pages.</p>
              )}
            </div>
            <div className="command-footer"><span>Northstar Studio</span><span>Move with search · Open with enter</span></div>
          </div>
        </div>
      )}
    </div>
  );
}

function readCookie(name: string) {
  const prefix = `${name}=`;
  const cookie = document.cookie.split("; ").find((item) => item.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : "";
}

function isSessionPayload(payload: unknown): payload is {
  user: { email: string; displayName: string | null };
  workspaceName: string;
} {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "user" in payload &&
    typeof payload.user === "object" &&
    payload.user !== null &&
    "email" in payload.user &&
    typeof payload.user.email === "string" &&
    "displayName" in payload.user &&
    (typeof payload.user.displayName === "string" || payload.user.displayName === null) &&
    "workspaceName" in payload &&
    typeof payload.workspaceName === "string"
  );
}

function getInitials(value: string, limit = 2) {
  const initials = value.trim().split(/\s+/).slice(0, limit).map((part) => part[0]?.toUpperCase()).join("");
  return initials || "NS";
}

function isHealthPayload(
  payload: unknown,
): payload is { status: "ok" | "degraded"; database: "connected" | "unconfigured" | "unavailable" } {
  if (typeof payload !== "object" || payload === null) return false;
  return (
    "status" in payload &&
    (payload.status === "ok" || payload.status === "degraded") &&
    "database" in payload &&
    (payload.database === "connected" || payload.database === "unconfigured" || payload.database === "unavailable")
  );
}
