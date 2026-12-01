import type { CveRecord, Severity } from "@/lib/models/cve";

export type WorkspacePage = "inventory" | "dashboard" | "search" | "analytics" | "assistant" | "settings" | "workspace";
export type WorkspaceProps = {
  page: WorkspacePage;
  initialQuery?: string;
  initialCweId?: string;
  initialDays?: string;
  initialCve?: string;
  initialQuestion?: string;
};
export type AssistantMessage = {
  role: "user" | "assistant";
  text: string;
  sources?: { id: string; url: string; severity: string; description: string }[];
  provider?: string;
  advisories?: { url: string; retrievedAt: string }[];
};
export type WatchlistStatus = "monitor" | "investigate" | "mitigate" | "resolved";
export type WatchlistEntry = {
  id: string;
  status: WatchlistStatus;
  addedAt: string;
  owner?: string;
  dueDate?: string;
  notes?: string;
  cachedRecord?: CveRecord;
};
export type TriageStatusFilter = "all" | WatchlistStatus;
export type PriorityFilter = "all" | "urgent" | "elevated" | "routine";
export type ProviderStatus = { claude: boolean; gemini: boolean };
export type RankedValue = [string, number];
export type WatchlistRecord = WatchlistEntry & { record: CveRecord; priorityScore: number };

export const watchlistStatuses: WatchlistStatus[] = ["monitor", "investigate", "mitigate", "resolved"];
export const priorityFilters: PriorityFilter[] = ["all", "urgent", "elevated", "routine"];
export const severities: Exclude<Severity, "Unknown">[] = ["Critical", "High", "Medium", "Low"];

export const pages: { id: WorkspacePage; label: string; href: string }[] = [
  { id: "dashboard", label: "Briefing", href: "/" },
  { id: "inventory", label: "My Inventory", href: "/inventory" },
  { id: "search", label: "CVE Index", href: "/search" },
  { id: "analytics", label: "Signals", href: "/analytics" },
  { id: "assistant", label: "Research Desk", href: "/assistant" },
  { id: "workspace", label: "Workspace", href: "/workspace" },
  { id: "settings", label: "About & settings", href: "/settings" },
];

export const pageCopy: Record<WorkspacePage, { kicker: string; title: string; deck: string }> = {
  workspace: { kicker: "YOUR TEAM & MONITORING", title: "A shared view of security.", deck: "Sign in to sync inventory, triage, and saved searches. Work with your team and follow new or changed indexed evidence." },
  inventory: {
    kicker: "ASSET INVENTORY",
    title: "Your assets, in context.",
    deck: "Keep your products and versions together. Compare live and indexed NVD configurations, and sign in to share inventory with your team.",
  },
  dashboard: {
    kicker: "VULNERABILITY INTELLIGENCE / THE BRIEFING",
    title: "The security brief.",
    deck: "Disclosures, context, and the signals that deserve a closer look. Read the public record with perspective.",
  },
  search: {
    kicker: "THE CVE INDEX",
    title: "The disclosure index.",
    deck: "Search NVD disclosures by product, CVE ID, or weakness class; refine by CVSS severity, publication window, or CWE.",
  },
  analytics: {
    kicker: "SIGNALS & PATTERNS",
    title: "Signals worth watching.",
    deck: "A concise reading of severity, weakness classes, and affected vendors in the current NVD result set.",
  },
  assistant: {
    kicker: "RESEARCH DESK",
    title: "The research desk.",
    deck: "Explore vulnerability context with an AI assistant grounded in current records from the National Vulnerability Database.",
  },
  settings: {
    kicker: "ABOUT THIS BRIEFING",
    title: "Behind the publication.",
    deck: "Sources, update behavior, and the server-side configuration behind this vulnerability intelligence workspace.",
  },
};

export const formatDate = (value: string) =>
  value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value)) : "Date unavailable";
export const formatTime = (value?: string) =>
  value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Waiting for feed";
export const vendorName = (product: string) => product.split(" / ")[0]?.replaceAll("_", " ") ?? product;

export function getTriageScore(
  record: CveRecord,
  now = Date.now(),
  assetCriticality?: string,
  remediationDueDate?: string,
) {
  const cvssPoints = Math.max(0, Math.min(record.score ?? 0, 10)) * 6;
  const knownExploitedPoints = record.knownExploited ? 30 : 0;
  const effectiveDueDate = [record.cisaActionDue, remediationDueDate]
    .filter((date): date is string => Boolean(date))
    .map((date) => new Date(date).getTime())
    .filter(Number.isFinite)
    .sort((a, b) => a - b)[0];
  const daysToDue = effectiveDueDate === undefined ? null : (effectiveDueDate - now) / 86_400_000;
  const overduePoints = daysToDue !== null && daysToDue < 0 ? 10 : daysToDue !== null && daysToDue <= 7 ? 5 : 0;
  const criticalityPoints = assetCriticality === "critical" ? 10 : assetCriticality === "high" ? 6 : 0;
  return Math.round(Math.min(100, cvssPoints + knownExploitedPoints + overduePoints + criticalityPoints));
}

export function getPriorityBand(score: number): Exclude<PriorityFilter, "all"> {
  if (score >= 75) return "urgent";
  if (score >= 50) return "elevated";
  return "routine";
}

const cvssMetricNames: Record<string, string> = {
  AV: "Attack vector",
  AC: "Attack complexity",
  AT: "Attack requirements",
  PR: "Privileges required",
  UI: "User interaction",
  S: "Scope",
  C: "Confidentiality",
  I: "Integrity",
  A: "Availability",
  AU: "Authentication",
  E: "Exploit maturity",
  RL: "Remediation level",
  RC: "Report confidence",
  CR: "Confidentiality requirement",
  IR: "Integrity requirement",
  AR: "Availability requirement",
  MAV: "Modified attack vector",
  MAC: "Modified attack complexity",
  MPR: "Modified privileges required",
  MUI: "Modified user interaction",
  MS: "Modified scope",
  MC: "Modified confidentiality",
  MI: "Modified integrity",
  MA: "Modified availability",
  VC: "Vulnerable system confidentiality",
  VI: "Vulnerable system integrity",
  VA: "Vulnerable system availability",
  SC: "Subsequent system confidentiality",
  SI: "Subsequent system integrity",
  SA: "Subsequent system availability",
};
const cvssMetricValues: Record<string, Record<string, string>> = {
  AV: { N: "Network", A: "Adjacent", L: "Local", P: "Physical" },
  AC: { L: "Low", H: "High" },
  AT: { N: "None", P: "Present" },
  PR: { N: "None", L: "Low", H: "High" },
  UI: { N: "None", R: "Required" },
  S: { U: "Unchanged", C: "Changed" },
  C: { N: "None", L: "Low", H: "High" },
  I: { N: "None", L: "Low", H: "High" },
  A: { N: "None", L: "Low", H: "High" },
  AU: { N: "None", S: "Single", M: "Multiple" },
};

export function explainCvssVector(vector: string | null) {
  if (!vector) return [];
  return vector.split("/").slice(1).flatMap((part) => {
    const separator = part.indexOf(":");
    if (separator < 1) return [];
    const key = part.slice(0, separator);
    const value = part.slice(separator + 1);
    return [{ label: cvssMetricNames[key] ?? key, value: cvssMetricValues[key]?.[value] ?? value }];
  });
}
