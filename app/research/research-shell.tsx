"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createContext, Suspense, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import Chatbot from "@/app/research/chatbot";
import Icon from "@/app/research/research-icon";
import UtilityPanel from "@/app/research/utility-panel";
import { useCloudWorkspace } from "@/app/components/workspace-provider";

const ShellContext = createContext({
  openTools: (_tab: string) => {},
});
export const useResearchShell = () => useContext(ShellContext);

function PanelFromUrl({ onChange }: { onChange: (tab: string) => void }) {
  const params = useSearchParams(); const panel = params.get("panel");
  useEffect(() => { onChange(panel ? ["inventory", "sources"].includes(panel) ? panel : "workspace" : ""); }, [panel, onChange]);
  return null;
}

export default function ResearchShell({ children }: { children: ReactNode }) {
  const cloud = useCloudWorkspace();
  const [theme, setTheme] = useState("light"); const [tools, setTools] = useState("");
  useEffect(() => { try { const saved = localStorage.getItem("vulnoscope.research-theme") === "dark" ? "dark" : "light"; setTheme(saved); document.documentElement.dataset.theme = saved; } catch { /* Theme remains usable without storage. */ } }, []);
  const openTools = useCallback((tab: string) => { setTools(tab); const url = new URL(location.href); url.searchParams.set("panel", tab); history.replaceState(history.state, "", url); }, []);
  function toggleTheme() { const next = theme === "light" ? "dark" : "light"; setTheme(next); document.documentElement.dataset.theme = next; try { localStorage.setItem("vulnoscope.research-theme", next); } catch { /* Session preference is still applied. */ } }
  function closeTools() { setTools(""); const url = new URL(location.href); url.searchParams.delete("panel"); history.replaceState(history.state, "", url); }

  return (
    <ShellContext.Provider value={{ openTools }}>
      <Suspense fallback={null}><PanelFromUrl onChange={setTools} /></Suspense>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <div className="research-app">
        <header className="app-masthead">
          <div className="studio-brand">
            <Link href="/" className="brand" aria-label="VulnoScope home"><span className="brand-glyph" aria-hidden="true"><span /></span><span>VulnoScope</span></Link>
          </div>
          <div className="studio-tools">
            <button className="studio-inventory" aria-label="Open product inventory" title="Product inventory" onClick={() => openTools("inventory")}><Icon name="layers" size={17} /><span>Inventory</span></button>
            <button className="theme-switch" aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`} title={`Switch to ${theme === "light" ? "dark" : "light"} theme`} onClick={toggleTheme}><Icon name={theme === "light" ? "moon" : "sun"} size={17} /><span>{theme === "light" ? "Bright" : "Dark"}</span></button>
            <button className="studio-account" aria-label="Open account and team" title={cloud.session?.user?.name || "Account & team"} onClick={() => openTools("workspace")}>{cloud.session?.user?.name ? Array.from(cloud.session.user.name)[0]?.toUpperCase() : <Icon name="user" size={17} />}</button>
          </div>
        </header>
        <div className="app-content"><div className="app-body">
          {(cloud.active || cloud.error) && <div className="workspace-sync-banner" role="status"><Icon name="cloud" size={16} /><span>{cloud.active?.name || "Workspace"} {cloud.active ? ` / ${cloud.active.role} / ${cloud.status}` : ""}</span>{cloud.error && <span role="alert">{cloud.error}</span>}<button onClick={() => openTools("workspace")}>Review workspace</button></div>}
          <main id="main-content" className="research-main">
            {children}
            <Suspense fallback={null}><Chatbot /></Suspense>
          </main>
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
