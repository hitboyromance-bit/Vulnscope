"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import Icon from "@/app/research/research-icon";
import UtilityPanel from "@/app/research/utility-panel";
import { useCloudWorkspace } from "@/app/components/workspace-provider";

const ShellContext = createContext({
  openTools: (_tab: string) => {},
});
export const useResearchShell = () => useContext(ShellContext);

function BrandMark() {
  return <svg className="brand-mark" viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="currentColor" /><path d="M9 13V9h4m6 0h4v4m0 6v4h-4m-6 0H9v-4" stroke="var(--brand-contrast)" strokeWidth="2" strokeLinecap="round" /><circle cx="16" cy="16" r="3" fill="var(--brand-contrast)" /></svg>;
}

function PanelFromUrl({ onChange }: { onChange: (tab: string) => void }) {
  const params = useSearchParams(); const panel = params.get("panel");
  useEffect(() => { onChange(panel ? ["inventory", "sources"].includes(panel) ? panel : "workspace" : ""); }, [panel, onChange]);
  return null;
}

export default function ResearchShell({ children }: { children: ReactNode }) {
  const pathname = usePathname(); const cloud = useCloudWorkspace();
  const [theme, setTheme] = useState("light"); const [tools, setTools] = useState("");
  const navigation = [
    { href: "/", label: "Dashboard", icon: "grid" },
    { href: "/search", label: "CVE Index", icon: "search" },
    { href: "/assistant", label: "AI Assistance", icon: "spark" },
  ];
  useEffect(() => { try { const saved = localStorage.getItem("vulnoscope.research-theme") === "dark" ? "dark" : "light"; setTheme(saved); document.documentElement.dataset.theme = saved; } catch { /* Theme remains usable without storage. */ } }, []);
  const openTools = useCallback((tab: string) => { setTools(tab); const url = new URL(location.href); url.searchParams.set("panel", tab); history.replaceState(history.state, "", url); }, []);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.shiftKey || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
      const input = document.querySelector<HTMLInputElement>('#main-content input[aria-keyshortcuts~="Control+K"]');
      if (input) { event.preventDefault(); input.focus(); }
    };
    window.addEventListener("keydown", shortcut); return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function toggleTheme() { const next = theme === "light" ? "dark" : "light"; setTheme(next); document.documentElement.dataset.theme = next; try { localStorage.setItem("vulnoscope.research-theme", next); } catch { /* Session preference is still applied. */ } }
  function closeTools() { setTools(""); const url = new URL(location.href); url.searchParams.delete("panel"); history.replaceState(history.state, "", url); }

  return (
    <ShellContext.Provider value={{ openTools }}>
      <Suspense fallback={null}><PanelFromUrl onChange={setTools} /></Suspense>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <div className="research-app">
        <header className="app-masthead">
          <div className="studio-brand">
            <Link href="/" className="brand" aria-label="VulnoScope home"><BrandMark /><span>VulnoScope</span></Link>
          </div>
          <nav className="studio-navigation" aria-label="Main navigation">
            {navigation.map((item) => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}><Icon name={item.icon} size={16} /><span>{item.label}</span></Link>)}
          </nav>
          <div className="studio-tools">
            <button className="studio-inventory" aria-label="Open product inventory" title="Product inventory" onClick={() => openTools("inventory")}><Icon name="layers" size={17} /><span>Inventory</span></button>
            <button className="theme-switch" aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`} title={`Switch to ${theme === "light" ? "dark" : "light"} theme`} onClick={toggleTheme}><Icon name={theme === "light" ? "moon" : "sun"} size={17} /><span>{theme === "light" ? "Bright" : "Dark"}</span></button>
            <button className="studio-account" aria-label="Open account and team" title={cloud.session?.user?.name || "Account & team"} onClick={() => openTools("workspace")}>{cloud.session?.user?.name ? Array.from(cloud.session.user.name)[0]?.toUpperCase() : <Icon name="user" size={17} />}</button>
          </div>
        </header>
        <div className="app-content"><div className="app-body">
          {(cloud.active || cloud.error) && <div className="workspace-sync-banner" role="status"><Icon name="cloud" size={16} /><span>{cloud.active?.name || "Workspace"} {cloud.active ? ` / ${cloud.active.role} / ${cloud.status}` : ""}</span>{cloud.error && <span role="alert">{cloud.error}</span>}<button onClick={() => openTools("workspace")}>Review workspace</button></div>}
          <main id="main-content" className="research-main">{children}</main>
          <footer className="app-footer">
            <div className="footer-imprint"><span className="footer-brand">vulnoscope</span><span>Independent vulnerability research.</span></div>
            <div className="footer-sources"><a href="https://www.cve.org/" target="_blank" rel="noreferrer">CVE</a><a href="https://cwe.mitre.org/" target="_blank" rel="noreferrer">MITRE CWE</a><a href="https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/" target="_blank" rel="noreferrer">OWASP</a></div>
            <div><button onClick={() => openTools("sources")}>Sources & methodology</button><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><span>&copy; {new Date().getFullYear()} VulnoScope</span></div>
          </footer>
        </div></div>
      </div>
      {tools && <UtilityPanel tab={tools} setTab={openTools} onClose={closeTools} />}
    </ShellContext.Provider>
  );
}
