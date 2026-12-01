import type { SavedSearch, SearchAlert } from "@/lib/models/saved-search";
import { saveLocalValue } from "@/lib/services/workspace-sync-service";

const SEARCHES_KEY = "vulnscope.saved-searches";
const ALERTS_KEY = "vulnscope.search-alerts";

export function readSavedSearches(): SavedSearch[] {
  const raw = window.localStorage.getItem(SEARCHES_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Saved searches must be an array.");
    return parsed.filter((item): item is SavedSearch => (
      item &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      typeof item.query === "string" &&
      typeof item.cweId === "string" &&
      typeof item.severity === "string" &&
      typeof item.days === "string" &&
      Array.isArray(item.seenIds) &&
      item.seenIds.every((id: unknown) => typeof id === "string") &&
      typeof item.lastCheckedAt === "string"
    ));
  } catch (error) {
    window.localStorage.removeItem(SEARCHES_KEY);
    console.error("Saved searches could not be read:", error);
    return [];
  }
}

export function saveSavedSearches(searches: SavedSearch[]) {
  saveLocalValue(SEARCHES_KEY, searches);
}

export function readSearchAlerts(): SearchAlert[] {
  const raw = window.localStorage.getItem(ALERTS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Search alerts must be an array.");
    return parsed.filter((item): item is SearchAlert => (
      item && typeof item.id === "string" && typeof item.searchId === "string" &&
      typeof item.searchName === "string" && typeof item.cveId === "string" &&
      typeof item.createdAt === "string"
    ));
  } catch (error) {
    window.localStorage.removeItem(ALERTS_KEY);
    console.error("Search alerts could not be read:", error);
    return [];
  }
}

export function saveSearchAlerts(alerts: SearchAlert[]) {
  window.localStorage.setItem(ALERTS_KEY, JSON.stringify(alerts.slice(0, 100)));
}
