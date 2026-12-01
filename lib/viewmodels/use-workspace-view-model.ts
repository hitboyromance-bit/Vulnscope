"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import type { CveRecord, Severity } from "@/lib/models/cve";
import type { CveChange } from "@/lib/models/cve-history";
import { useInventoryViewModel } from "@/lib/viewmodels/use-inventory-view-model";
import { useSavedSearchesViewModel } from "@/lib/viewmodels/use-saved-searches-view-model";
import { useCveIndexViewModel } from "@/lib/viewmodels/use-cve-index-view-model";
import { observeCveRecords, readCveChanges } from "@/lib/services/cve-history-service";
import { csvExport, downloadExport } from "@/lib/services/export-service";
import { canEditWorkspace, REMOTE_CHANGE } from "@/lib/services/workspace-sync-service";
import {
  assistantUrl,
  fetchProviderStatus,
  readWatchlist,
  requestAssistantAnswer,
  saveWatchlist,
} from "@/lib/services/workspace-service";
import {
  getPriorityBand,
  getTriageScore,
  type PriorityFilter,
  type ProviderStatus,
  type TriageStatusFilter,
  type WatchlistEntry,
  type WatchlistRecord,
  type WatchlistStatus,
  vendorName,
  watchlistStatuses,
  type WorkspacePage,
} from "@/lib/models/workspace";

export function useWorkspaceViewModel({
  page,
  initialQuery = "",
  initialCweId = "",
  initialDays = "30",
  initialCve = "",
  initialQuestion = "",
}: {
  page: WorkspacePage;
  initialQuery?: string;
  initialCweId?: string;
  initialDays?: string;
  initialCve?: string;
  initialQuestion?: string;
}) {
  const index = useCveIndexViewModel({ initialQuery, initialCweId, initialDays });
  const inventory = useInventoryViewModel(index.records);
  const savedSearches = useSavedSearchesViewModel({
    query: index.query,
    cweId: index.cweId,
    severity: index.severity,
    days: index.days,
  });
  const [question, setQuestion] = useState(initialQuestion || (
    initialCve
      ? `Analyze ${initialCve}: summarize severity, impact, affected products, and what an analyst should verify next.`
      : ""
  ));
  const [messages, setMessages] = useState<Awaited<ReturnType<typeof requestAssistantAnswer>>[]>([]);
  const [asking, setAsking] = useState(false);
  const [assistantError, setAssistantError] = useState("");
  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistEntry[]>([]);
  const [watchlistLoaded, setWatchlistLoaded] = useState(false);
  const [triageStatusFilter, setTriageStatusFilter] = useState<TriageStatusFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [cveChanges, setCveChanges] = useState<CveChange[]>([]);

  useEffect(() => {
    setWatchlist(readWatchlist());
    setWatchlistLoaded(true);
    const reload = () => setWatchlist(readWatchlist());
    window.addEventListener(REMOTE_CHANGE, reload);
    return () => window.removeEventListener(REMOTE_CHANGE, reload);
  }, []);

  useEffect(() => {
    if (!watchlistLoaded) return;
    try {
      saveWatchlist(watchlist);
    } catch (error) {
      console.error("Saved watchlist could not be updated:", error);
    }
  }, [watchlist, watchlistLoaded]);

  useEffect(() => {
    if (!watchlistLoaded || !index.records.length || index.mode === "demo" || !canEditWorkspace()) return;
    const recordsById = new Map(index.records.map((record) => [record.id, record]));
    setWatchlist((current) => {
      let updated = false;
      const next = current.map((entry) => {
        const record = recordsById.get(entry.id);
        if (!record || JSON.stringify(entry.cachedRecord) === JSON.stringify(record)) return entry;
        updated = true;
        return { ...entry, cachedRecord: record };
      });
      return updated ? next : current;
    });
  }, [index.records, index.mode, watchlistLoaded]);

  useEffect(() => {
    setCveChanges(readCveChanges());
  }, []);

  useEffect(() => {
    if (!index.records.length || index.loading || index.mode === "demo") return;
    try {
      setCveChanges(observeCveRecords(index.records));
    } catch (error) {
      console.error("CVE changes could not be recorded:", error);
      setCveChanges(readCveChanges());
    }
  }, [index.fetchedAt, index.loading, index.mode, index.records]);

  useEffect(() => {
    if (page !== "settings") return;
    const controller = new AbortController();
    void fetchProviderStatus(controller.signal)
      .then(setProviderStatus)
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          console.error("Provider status request failed:", error);
        }
      });
    return () => controller.abort();
  }, [page]);

  useEffect(() => {
    const closeSelectedRecord = (event: KeyboardEvent) => {
      if (event.key === "Escape") index.setSelected(null);
      if (
        event.key === "/" &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement)
      ) {
        event.preventDefault();
        document.getElementById("global-cve-search")?.focus();
      }
    };
    window.addEventListener("keydown", closeSelectedRecord);
    return () => window.removeEventListener("keydown", closeSelectedRecord);
  }, [index.setSelected]);

  const counts = useMemo(() => {
    const totals: Record<Severity, number> = { Critical: 0, High: 0, Medium: 0, Low: 0, None: 0, Unknown: 0 };
    index.records.forEach((record) => { totals[record.severity] += 1; });
    return totals;
  }, [index.records]);

  const vendors = useMemo(() => {
    const totals = new Map<string, number>();
    index.records.forEach((record) => {
      const seen = new Set<string>();
      record.products.forEach((product) => {
        const vendor = vendorName(product).trim();
        if (vendor && !seen.has(vendor)) {
          totals.set(vendor, (totals.get(vendor) ?? 0) + 1);
          seen.add(vendor);
        }
      });
    });
    return [...totals].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [index.records]);

  const weaknesses = useMemo(() => {
    const totals = new Map<string, number>();
    index.records.forEach((record) => record.weaknesses.forEach((weakness) => {
      totals.set(weakness, (totals.get(weakness) ?? 0) + 1);
    }));
    return [...totals].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [index.records]);

  const featured = useMemo(
    () => index.records.find((record) => record.severity === "Critical" || record.severity === "High") ?? index.records[0],
    [index.records],
  );

  const watchlistRecords = useMemo(() =>
    watchlist
      .map((entry) => {
        const record = index.records.find((item) => item.id === entry.id) ?? entry.cachedRecord ?? {
          id: entry.id,
          description: "This item predates local record caching. Search the CVE ID to refresh its details.",
          severity: "Unknown" as const,
          score: null,
          vector: null,
          published: "",
          lastModified: "",
          products: [],
          affectedConfigurations: [],
          weaknesses: [],
          references: [],
          knownExploited: false,
          cisaActionDue: null,
          cisaRequiredAction: null,
          status: null,
        };
        const criticality = inventory.matches.find((match) => match.record.id === entry.id)?.asset.criticality;
        return { ...entry, record, priorityScore: getTriageScore(record, Date.now(), criticality, entry.dueDate) };
      })
      .filter((entry): entry is WatchlistRecord => Boolean(entry))
      .sort((a, b) => b.priorityScore - a.priorityScore || b.addedAt.localeCompare(a.addedAt)),
  [index.records, inventory.matches, watchlist]);

  const visibleWatchlistRecords = useMemo(() => watchlistRecords.filter(({ status, priorityScore }) => (
    (triageStatusFilter === "all" || status === triageStatusFilter) &&
    (priorityFilter === "all" || getPriorityBand(priorityScore) === priorityFilter)
  )), [priorityFilter, triageStatusFilter, watchlistRecords]);

  const askAssistant = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const website = String(form.get("website") ?? "");
    if (website) {
      setAssistantError("The request could not be submitted. Please try again.");
      return;
    }
    const prompt = question.trim();
    if (!prompt || asking) return;
    setMessages((current) => [...current, { role: "user", text: prompt }]);
    setQuestion("");
    setAssistantError("");
    setAsking(true);
    try {
      const answer = await requestAssistantAnswer(prompt, website);
      setMessages((current) => [...current, answer]);
    } catch (error) {
      setAssistantError(error instanceof Error ? error.message : "Assistant request failed.");
    } finally {
      setAsking(false);
    }
  }, [asking, question]);

  const startResearch = useCallback((record: CveRecord) => {
    window.location.href = assistantUrl(record.id);
  }, []);

  const toggleWatchlist = useCallback((record: CveRecord) => {
    if (!canEditWorkspace()) return;
    setWatchlist((current) => {
      if (current.some((entry) => entry.id === record.id)) {
        return current.filter((entry) => entry.id !== record.id);
      }
      return [{ id: record.id, status: "monitor", addedAt: new Date().toISOString(), cachedRecord: record }, ...current];
    });
  }, []);

  const updateWatchlistStatus = useCallback((id: string, status: WatchlistStatus) => {
    if (!canEditWorkspace()) return;
    setWatchlist((current) => current.map((entry) => entry.id === id ? { ...entry, status } : entry));
  }, []);

  const updateRemediation = useCallback((id: string, fields: { owner?: string; dueDate?: string; notes?: string }) => {
    if (!canEditWorkspace()) return;
    setWatchlist((current) => current.map((entry) => entry.id === id ? {
      ...entry,
      ...(fields.owner === undefined ? {} : { owner: fields.owner.slice(0, 100) }),
      ...(fields.dueDate === undefined ? {} : { dueDate: fields.dueDate }),
      ...(fields.notes === undefined ? {} : { notes: fields.notes.slice(0, 1000) }),
    } : entry));
  }, []);

  const exportCurrentRecords = useCallback((format: "csv" | "json" = "csv") => {
    if (!index.records.length) return;
    if (format === "json") {
      downloadExport("vulnoscope-cve-results.json", JSON.stringify(index.records, null, 2), "application/json");
      return;
    }
    const rows = index.records.map((record) => ({
      cveId: record.id,
      severity: record.severity,
      cvssScore: record.score,
      published: record.published,
      knownExploited: record.knownExploited,
      products: record.products.join("; "),
      description: record.description,
      nvdUrl: `https://nvd.nist.gov/vuln/detail/${record.id}`,
    }));
    downloadExport("vulnoscope-cve-results.csv", csvExport(rows), "text/csv;charset=utf-8");
  }, [index.records]);

  const exportRemediation = useCallback((format: "csv" | "json" = "csv") => {
    const rows = watchlistRecords.map(({ id, status, owner, dueDate, notes, priorityScore, record }) => ({
      cveId: id,
      status,
      priorityScore,
      owner: owner ?? "",
      dueDate: dueDate ?? "",
      notes: notes ?? "",
      severity: record.severity,
      cvssScore: record.score,
      knownExploited: record.knownExploited,
      description: record.description,
      nvdUrl: `https://nvd.nist.gov/vuln/detail/${id}`,
    }));
    const filename = `vulnoscope-remediation-queue.${format}`;
    downloadExport(filename, format === "json" ? JSON.stringify(watchlistRecords, null, 2) : csvExport(rows),
      format === "json" ? "application/json" : "text/csv;charset=utf-8");
  }, [watchlistRecords]);

  const isWatchlisted = useCallback(
    (id: string) => watchlist.some((entry) => entry.id === id),
    [watchlist],
  );

  return {
    ...index,
    counts,
    vendors,
    weaknesses,
    featured,
    question,
    setQuestion,
    messages,
    asking,
    assistantError,
    askAssistant,
    providerStatus,
    inventory,
    savedSearches,
    cveChanges,
    watchlistRecords,
    visibleWatchlistRecords,
    watchlistStatuses,
    triageStatusFilter,
    setTriageStatusFilter,
    priorityFilter,
    setPriorityFilter,
    isWatchlisted,
    toggleWatchlist,
    updateWatchlistStatus,
    updateRemediation,
    exportCurrentRecords,
    exportRemediation,
    startResearch,
  };
}
