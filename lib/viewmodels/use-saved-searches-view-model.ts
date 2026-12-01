"use client";

import { useCallback, useEffect, useState } from "react";
import type { SavedSearch, SearchAlert } from "@/lib/models/saved-search";
import { fetchCveIndex } from "@/lib/services/cve-index-service";
import { canEditWorkspace, REMOTE_CHANGE } from "@/lib/services/workspace-sync-service";
import {
  readSavedSearches,
  readSearchAlerts,
  saveSavedSearches,
  saveSearchAlerts,
} from "@/lib/services/saved-search-service";

export function useSavedSearchesViewModel(current: {
  query: string;
  cweId: string;
  severity: string;
  days: string;
}) {
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [alerts, setAlerts] = useState<SearchAlert[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSearches(readSavedSearches());
    setAlerts(readSearchAlerts());
    setLoaded(true);
    const reload = () => { setSearches(readSavedSearches()); setAlerts(readSearchAlerts()); };
    window.addEventListener(REMOTE_CHANGE, reload);
    return () => window.removeEventListener(REMOTE_CHANGE, reload);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      saveSavedSearches(searches);
      saveSearchAlerts(alerts);
    } catch (storageError) {
      console.error("Saved-search data could not be persisted:", storageError);
      setError("Browser storage is unavailable; saved-search changes may not persist.");
    }
  }, [alerts, loaded, searches]);

  const saveCurrentSearch = useCallback((name: string) => {
    if (!canEditWorkspace()) { setError("This workspace is read-only."); return false; }
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("Give this saved search a name.");
      return false;
    }
    if (searches.some((search) => search.name.toLowerCase() === trimmedName.toLowerCase())) {
      setError("A saved search already uses that name.");
      return false;
    }
    if (searches.length >= 50) {
      setError("You can save up to 50 searches in this browser.");
      return false;
    }
    setSearches((items) => [{
      id: crypto.randomUUID(),
      name: trimmedName.slice(0, 80),
      query: current.query.trim(),
      cweId: current.cweId.trim(),
      severity: current.severity,
      days: current.days,
      seenIds: [],
      lastCheckedAt: "",
    }, ...items]);
    setError("");
    return true;
  }, [current, searches]);

  const removeSearch = useCallback((id: string) => {
    if (!canEditWorkspace()) return;
    setSearches((items) => items.filter((search) => search.id !== id));
    setAlerts((items) => items.filter((alert) => alert.searchId !== id));
  }, []);

  const checkAlerts = useCallback(async () => {
    if (!canEditWorkspace()) { setError("This workspace is read-only."); return; }
    if (checking || searches.length === 0) return;
    setChecking(true);
    setError("");
    try {
      const updated: SavedSearch[] = [];
      const newAlerts: SearchAlert[] = [];
      for (const search of searches) {
        const result = await fetchCveIndex({
          query: search.query,
          cweId: search.cweId,
          severity: search.severity,
          days: search.days,
          pageIndex: 0,
        });
        if (result.mode === "demo") {
          throw new Error(`Could not check “${search.name}”: the NVD feed returned preview data.`);
        }
        const ids = result.records.map((record) => record.id);
        if (search.lastCheckedAt) {
          for (const cveId of ids.filter((id) => !search.seenIds.includes(id))) {
            newAlerts.push({
              id: crypto.randomUUID(),
              searchId: search.id,
              searchName: search.name,
              cveId,
              createdAt: new Date().toISOString(),
            });
          }
        }
        updated.push({ ...search, seenIds: [...new Set([...ids, ...search.seenIds])].slice(0, 500), lastCheckedAt: new Date().toISOString() });
      }
      setSearches(updated);
      if (newAlerts.length) setAlerts((items) => [...newAlerts, ...items].slice(0, 100));
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : "Could not check saved searches.");
    } finally {
      setChecking(false);
    }
  }, [checking, searches]);

  return { searches, alerts, checking, error, saveCurrentSearch, removeSearch, checkAlerts };
}
