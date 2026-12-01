"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ResearchRecord } from "@/lib/models/research";
import type { CveRecord } from "@/lib/models/cve";
import type { WatchlistEntry } from "@/lib/models/workspace";
import { readWatchlist, saveWatchlist } from "@/lib/services/workspace-service";
import { canEditWorkspace, REMOTE_CHANGE } from "@/lib/services/workspace-sync-service";

export function useResearchData<T>(url: string, refreshInterval = 0) {
  const [state, setState] = useState<{ url: string; data: T | null; loading: boolean; refreshing: boolean; error: string; checkedAt: string | null }>({ url, data: null, loading: true, refreshing: false, error: "", checkedAt: null });
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  const cached = useRef<{ url: string; etag: string; data: T } | null>(null);
  const reload = useCallback(() => { if (!request.current) setRevision((n) => n + 1); }, []);
  useEffect(() => {
    if (!refreshInterval) return;
    const refresh = () => { if (document.visibilityState === "visible" && navigator.onLine) reload(); };
    const timer = setInterval(refresh, refreshInterval);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("online", refresh); };
  }, [refreshInterval, reload]);
  useEffect(() => {
    const controller = new AbortController(); request.current = controller; let active = true;
    const timer = setTimeout(() => controller.abort(), 45000);
    setState((previous) => refreshInterval && previous.url === url && previous.data
      ? { ...previous, refreshing: true, error: "" }
      : { url, data: null, loading: true, refreshing: false, error: "", checkedAt: null });
    void (async () => {
      try {
        const previous = refreshInterval && cached.current?.url === url ? cached.current : null;
        const response = await fetch(url, { signal: controller.signal, cache: "no-store", headers: previous?.etag ? { "If-None-Match": previous.etag } : undefined });
        if (response.status === 304 && previous) {
          if (active) setState({ url, data: previous.data, loading: false, refreshing: false, error: "", checkedAt: new Date().toISOString() });
          return;
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "The research service could not load this view.");
        if (active) {
          cached.current = { url, data: result as T, etag: response.headers.get("etag") || "" };
          setState({ url, data: result as T, loading: false, refreshing: false, error: "", checkedAt: new Date().toISOString() });
        }
      } catch (failure) {
        if (active) setState((previous) => ({ url, data: refreshInterval && previous.url === url ? previous.data : null, loading: false, refreshing: false, checkedAt: previous.url === url ? previous.checkedAt : null, error: controller.signal.aborted ? "The research service took too long. Please retry." : failure instanceof Error ? failure.message : "The research service could not load this view." }));
      } finally { clearTimeout(timer); if (request.current === controller) request.current = null; }
    })();
    return () => { active = false; clearTimeout(timer); controller.abort(); if (request.current === controller) request.current = null; };
  }, [url, revision, refreshInterval]);
  const current = state.url === url ? state : { data: null, loading: true, refreshing: false, error: "", checkedAt: null };
  return { ...current, reload };
}
export function useBookmarks() {
  const [entries, setEntries] = useState<WatchlistEntry[]>([]); const [error, setError] = useState("");
  useEffect(() => {
    const update = () => setEntries(readWatchlist()); update();
    window.addEventListener(REMOTE_CHANGE, update); window.addEventListener("vulnoscope:bookmarks", update);
    return () => { window.removeEventListener(REMOTE_CHANGE, update); window.removeEventListener("vulnoscope:bookmarks", update); };
  }, []);
  const toggle = useCallback((record: CveRecord | ResearchRecord) => {
    if (!canEditWorkspace()) { setError("Your workspace is read-only. Choose an editable workspace to change bookmarks."); return; }
    try {
      const current = readWatchlist(); const exists = current.some((entry) => entry.id === record.id);
      if (!exists && current.length >= 500) throw new Error("You can bookmark up to 500 CVEs in a workspace.");
      saveWatchlist(exists ? current.filter((entry) => entry.id !== record.id) : [{ id: record.id, status: "monitor", addedAt: new Date().toISOString(), cachedRecord: record }, ...current]);
      window.dispatchEvent(new Event("vulnoscope:bookmarks")); setError("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not save this bookmark."); }
  }, []);
  return { entries, error, toggle, has: (id: string) => entries.some((entry) => entry.id === id) };
}
export function useDatasetSync(onSuccess: () => void) {
  const [syncing, setSyncing] = useState(false); const [message, setMessage] = useState(""); const latest = useRef(onSuccess); latest.current = onSuccess;
  const sync = async () => {
    setSyncing(true); setMessage("");
    try {
      const response = await fetch("/api/research/sync", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Collection could not be refreshed.");
      if (result.degraded) throw new Error("NVD could not be refreshed. Stored records remain available; retry shortly.");
      setMessage(result.skipped ? "A monitoring worker is already collecting records." : `Collection refreshed. ${result.updated} new or changed records saved.`); latest.current();
    } catch (failure) { setMessage(failure instanceof Error ? failure.message : "Refresh failed. Retry shortly."); }
    finally { setSyncing(false); }
  };
  return { syncing, message, sync };
}
