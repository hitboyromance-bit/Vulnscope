import { saveLocalValue } from "@/lib/services/workspace-sync-service";
import type {
  AssistantMessage,
  ProviderStatus,
  WatchlistEntry,
} from "@/lib/models/workspace";

export async function requestAssistantAnswer(question: string, website = ""): Promise<AssistantMessage> {
  const response = await fetch("/api/assistant", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ question, website }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Assistant request failed.");
  return {
    role: "assistant",
    text: result.answer,
    sources: result.sources,
    provider: result.provider,
    advisories: result.advisories,
  };
}

export async function fetchProviderStatus(signal: AbortSignal): Promise<ProviderStatus> {
  const response = await fetch("/api/status", { signal });
  if (!response.ok) throw new Error("Unable to read provider configuration.");
  const result = await response.json() as { providers: ProviderStatus };
  return result.providers;
}

export function readWatchlist(): WatchlistEntry[] {
  try {
    const raw = window.localStorage.getItem("vulnscope.watchlist");
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Saved watchlist must be an array.");
    return parsed.filter((entry): entry is WatchlistEntry => (
      entry &&
      typeof entry.id === "string" &&
      typeof entry.addedAt === "string" &&
      ["monitor", "investigate", "mitigate", "resolved"].includes(entry.status)
    ));
  } catch (error) {
    console.error("Saved watchlist could not be read:", error);
    return [];
  }
}

export function saveWatchlist(watchlist: WatchlistEntry[]) {
  saveLocalValue("vulnscope.watchlist", watchlist);
}

export function assistantUrl(cveId: string) {
  const prompt = encodeURIComponent(
    `Analyze ${cveId}: summarize severity, impact, affected products, and what an analyst should verify next.`,
  );
  return `/assistant?cve=${encodeURIComponent(cveId)}&question=${prompt}`;
}
