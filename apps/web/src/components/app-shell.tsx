"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ChevronDown,
  Compass,
  Cpu,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  Sparkles,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

const navigation = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/discovery", label: "Discovery", icon: Compass },
  { href: "/providers", label: "AI providers", icon: Cpu },
];

export default function AppShell({
  children,
  user,
}: {
  children: React.ReactNode;
  user: { name: string; email: string; role: string };
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    try {
      await apiFetch("/api/v1/auth/logout", { method: "POST" });
      router.replace("/login");
    } catch (error) {
      console.error("Could not sign out.", error);
    }
  }

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <a className="brand sidebar-brand" href="/dashboard">
          <span className="brand-mark"><Sparkles size={17} /></span>
          <span>agency<span className="brand-light">.os</span></span>
          <span className="workspace-chevron"><ChevronDown size={14} /></span>
        </a>
        <div className="workspace-switch" aria-label="Current workspace">
          <span className="workspace-avatar">A</span>
          <span className="workspace-name"><strong>Agency workspace</strong><small>Owner workspace</small></span>
          <ChevronDown size={14} />
        </div>
        <button className="search-trigger" type="button" disabled aria-label="Search is not available yet">
          <Search size={15} /><span>Search workspace</span><kbd>⌘ K</kbd>
        </button>
        <div className="nav-section-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ href, label, icon: Icon }) => (
            <a className={`nav-link ${pathname === href ? "active" : ""}`} href={href} key={href}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
              {href === "/dashboard" && pathname === href && <span className="nav-active-mark" />}
            </a>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection-card">
            <div className="connection-heading"><span className="connection-dot" />System status</div>
            <p>Connected services are verified from live API checks.</p>
            <a href="/providers">View integrations <span>→</span></a>
          </div>
          <button className="profile-button" onClick={signOut} type="button">
            <span className="profile-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
            <span className="profile-copy"><strong>{user.name}</strong><small>{user.email}</small></span>
            <LogOut size={15} />
          </button>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{pathname === "/providers" ? "AI providers" : pathname === "/discovery" ? "Discovery" : "Overview"}</strong></div>
          <div className="topbar-actions">
            <span className="environment-badge"><span />LOCAL ENVIRONMENT</span>
            <button type="button" className="icon-button" aria-label="Activity feed not available yet" disabled><Activity size={17} /></button>
            <button type="button" className="icon-button" aria-label="Settings not available yet" disabled><Settings size={17} /></button>
            <span className="topbar-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          </div>
        </header>
        <main className="content-area">{children}</main>
      </div>
    </div>
  );
}
