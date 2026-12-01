"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { emptySharedDocument, sharedDocumentSchema, type CloudWorkspace, type DocumentVersion, type SessionState } from "@/lib/models/cloud-workspace";
import { cloudRequest, LOCAL_CHANGE, readLocalDocument, replaceLocalDocument, setWorkspaceWritable } from "@/lib/services/workspace-sync-service";
import { downloadExport } from "@/lib/services/export-service";

type Context = {
  session: SessionState | null; active: CloudWorkspace | null; status: string; error: string; conflict: boolean;
  authenticate: (action: string, body: unknown) => Promise<void>; logout: () => Promise<void>;
  refresh: () => Promise<void>; select: (id: string) => Promise<void>; reload: () => Promise<void>;
  importGuest: () => void; exportEdits: () => void;
};
const WorkspaceContext = createContext<Context | null>(null);
const backupKey = "vulnoscope.guest-backup";
const selectedKey = "vulnoscope.active-workspace";
const pendingKey = (id: string) => `vulnoscope.pending-workspace:${id}`;
export function useCloudWorkspace() { const context = useContext(WorkspaceContext); if (!context) throw new Error("Workspace provider missing"); return context; }

export default function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState | null>(null);
  const [active, setActive] = useState<CloudWorkspace | null>(null);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("Browser workspace");
  const [error, setError] = useState(""); const [conflict, setConflict] = useState(false);
  const engine = useRef({ active: null as CloudWorkspace | null, revision: 0, text: "", dirty: false, busy: false, conflict: false, generation: 0 });

  const restoreGuest = useCallback(() => {
    try {
    const saved = localStorage.getItem(backupKey);
    if (saved) { const document = sharedDocumentSchema.safeParse(JSON.parse(saved)); replaceLocalDocument(document.success ? document.data : emptySharedDocument()); }
    else if (localStorage.getItem(selectedKey)) replaceLocalDocument(emptySharedDocument());
    localStorage.removeItem(backupKey); localStorage.removeItem(selectedKey);
    } catch { setError("Browser storage is unavailable or contains an unreadable backup. Export any recoverable data before clearing browser storage."); }
    Object.assign(engine.current, { active: null, dirty: false, conflict: false });
    engine.current.generation++; setWorkspaceWritable(true); setActive(null); setConflict(false); setStatus("Browser workspace");
  }, []);
  const sync = useCallback(async (poll = false) => {
    const state = engine.current;
    if (!state.active || state.busy || state.conflict) return;
    state.busy = true; const generation = state.generation;
    try {
      if (state.dirty && state.active.role !== "viewer") {
        const document = readLocalDocument(); const text = JSON.stringify(document);
        setStatus("Saving shared changes…");
        const saved = await cloudRequest<{ revision: number }>(`workspaces/${state.active.id}/document`, "PUT", { revision: state.revision, document });
        if (generation !== state.generation) return;
        state.revision = saved.revision; state.text = text;
        state.dirty = JSON.stringify(readLocalDocument()) !== text;
        if (state.dirty) localStorage.setItem(pendingKey(state.active.id), JSON.stringify({ revision: state.revision, document: readLocalDocument() }));
        else localStorage.removeItem(pendingKey(state.active.id));
        setStatus(state.dirty ? "Changes waiting to sync" : "Shared changes saved"); setError("");
      } else if (poll) {
        const result = await cloudRequest<DocumentVersion>(`workspaces/${state.active.id}/document`);
        if (generation !== state.generation || state.dirty) return;
        if (result.revision !== state.revision) {
          state.revision = result.revision; state.text = JSON.stringify(result.document); replaceLocalDocument(result.document);
        }
        setStatus(state.active.role === "viewer" ? "Shared workspace · read only" : "Shared changes saved"); setError("");
      }
    } catch (failure) {
      if (generation !== state.generation) return;
      const code = (failure as { status?: number }).status;
      if (code === 401 || code === 404) { restoreGuest(); setSession(null); }
      if (code === 409 || code === 403) { state.conflict = true; setConflict(true); setWorkspaceWritable(false); }
      setError(failure instanceof Error ? failure.message : "Synchronization failed. Your edits remain in this browser."); setStatus("Sync needs attention");
    } finally { state.busy = false; }
  }, [restoreGuest]);

  const activate = useCallback(async (workspace: CloudWorkspace, discard = false) => {
    if (engine.current.busy) throw new Error("Wait for the current save to finish.");
    if (engine.current.dirty && !discard) {
      await sync();
      if (engine.current.dirty) throw new Error("Export your pending edits and reload the shared copy before switching workspaces.");
    }
    setWorkspaceWritable(false);
    try {
      const result = await cloudRequest<DocumentVersion>(`workspaces/${workspace.id}/document`);
      if (!localStorage.getItem(backupKey)) localStorage.setItem(backupKey, JSON.stringify(readLocalDocument()));
      const pendingText = discard ? null : localStorage.getItem(pendingKey(workspace.id));
      const pending = pendingText ? JSON.parse(pendingText) as DocumentVersion : null;
      const conflicted = Boolean(pending && (pending.revision !== result.revision || workspace.role === "viewer"));
      Object.assign(engine.current, { active: workspace, revision: result.revision, text: JSON.stringify(result.document), dirty: Boolean(pending), conflict: conflicted });
      engine.current.generation++; replaceLocalDocument(pending?.document || result.document);
      if (discard) localStorage.removeItem(pendingKey(workspace.id));
      localStorage.setItem(selectedKey, workspace.id); setActive(workspace); setConflict(conflicted);
      setError(conflicted ? "Another team member updated this workspace. Your pending edits were recovered from this browser; export them or reload the shared copy." : "");
      setStatus(conflicted ? "Sync needs attention" : pending ? "Changes waiting to sync" : workspace.role === "viewer" ? "Shared workspace · read only" : "Shared changes saved");
    } finally { setWorkspaceWritable(engine.current.active?.role !== "viewer" && !engine.current.conflict); }
  }, [sync]);
  const refresh = useCallback(async () => {
    const next = await cloudRequest<SessionState>("auth/session"); setSession(next);
    if (!next.user) { restoreGuest(); return; }
    const selected = next.workspaces.find((w) => w.id === (engine.current.active?.id || localStorage.getItem(selectedKey))) || next.workspaces[0];
    if (!selected) { restoreGuest(); return; }
    if (selected && (!engine.current.active || selected.id !== engine.current.active.id)) await activate(selected);
    else if (selected) { engine.current.active = selected; setActive(selected); setWorkspaceWritable(selected.role !== "viewer" && !engine.current.conflict); }
  }, [activate, restoreGuest]);

  useEffect(() => {
    let disposed = false;
    void refresh().catch((failure) => { if (!disposed) { restoreGuest(); setError(failure.message); } }).finally(() => { if (!disposed) setReady(true); });
    const change = () => {
      const state = engine.current; if (!state.active || state.active.role === "viewer" || state.conflict) return;
      state.dirty = JSON.stringify(readLocalDocument()) !== state.text;
      if (state.dirty) localStorage.setItem(pendingKey(state.active.id), JSON.stringify({ revision: state.revision, document: readLocalDocument() }));
      if (state.dirty) setStatus("Changes waiting to sync");
    };
    window.addEventListener(LOCAL_CHANGE, change);
    const flush = setInterval(() => void sync(), 1000);
    const poll = setInterval(() => void sync(true), 15000);
    const unload = (event: BeforeUnloadEvent) => { if (engine.current.dirty) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("beforeunload", unload);
    return () => { disposed = true; clearInterval(flush); clearInterval(poll); window.removeEventListener(LOCAL_CHANGE, change); window.removeEventListener("beforeunload", unload); };
  }, [refresh, restoreGuest, sync]);

  const value: Context = {
    session, active, status, error, conflict, refresh,
    authenticate: async (action, body) => { await cloudRequest(`auth/${action}`, "POST", body); await refresh(); },
    logout: async () => { if (engine.current.dirty) { await sync(); if (engine.current.dirty) throw new Error("Export your edits and reload the shared copy before signing out."); } await cloudRequest("auth/logout", "POST", {}); restoreGuest(); await refresh(); },
    select: async (id) => {
      let target = session?.workspaces.find((w) => w.id === id);
      if (!target) { const next = await cloudRequest<SessionState>("auth/session"); setSession(next); target = next.workspaces.find((w) => w.id === id); }
      if (!target) throw new Error("This workspace is not available to your account.");
      await activate(target);
    },
    reload: async () => { if (active) await activate(active, true); },
    exportEdits: () => downloadExport("vulnoscope-pending-edits.json", JSON.stringify(readLocalDocument(), null, 2), "application/json"),
    importGuest: () => {
      if (!active || active.role === "viewer" || engine.current.conflict) return;
      const guest = localStorage.getItem(backupKey); if (!guest) return;
      const current = readLocalDocument(); const original = JSON.parse(guest);
      const merge = <T extends { id: string }>(existing: T[], incoming: T[], max: number) => [...new Map([...incoming, ...existing].map((item) => [item.id, item])).values()].slice(0, max);
      replaceLocalDocument({ inventory: merge(current.inventory, original.inventory, 500), watchlist: merge(current.watchlist, original.watchlist, 500), searches: merge(current.searches, original.searches, 50) });
      engine.current.dirty = true; setStatus("Changes waiting to sync");
      localStorage.setItem(pendingKey(active.id), JSON.stringify({ revision: engine.current.revision, document: readLocalDocument() }));
    },
  };
  return <WorkspaceContext.Provider value={value}>{ready ? children : <main className="workspace-loading" role="status">Opening your workspace…</main>}</WorkspaceContext.Provider>;
}
