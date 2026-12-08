import type { CveRecord, Severity } from "@/lib/models/cve";

export const domains = [
  { id: "web", label: "Web Applications", icon: "globe", description: "Web servers, applications, and content platforms" },
  { id: "networking", label: "Networking", icon: "network", description: "Routers, firewalls, and network infrastructure" },
  { id: "os", label: "Operating Systems", icon: "terminal", description: "Kernels, system services, and desktop platforms" },
  { id: "databases", label: "Databases", icon: "database", description: "Database engines and data management systems" },
  { id: "embedded", label: "IoT & Embedded", icon: "chip", description: "Connected devices and embedded software" },
  { id: "cloud", label: "Cloud & Virtualization", icon: "cloud", description: "Cloud infrastructure, containers, and hypervisors" },
  { id: "mobile", label: "Mobile", icon: "mobile", description: "Mobile operating systems and applications" },
  { id: "hardware", label: "Hardware", icon: "cpu", description: "Processors, chipsets, and hardware components" },
  { id: "libraries", label: "Libraries & Development Tools", icon: "code", description: "Dependencies, frameworks, and developer tooling" },
  { id: "unclassified", label: "Unclassified", icon: "layers", description: "Awaiting sufficient component evidence" },
] as const;
export type DomainId = typeof domains[number]["id"];
export type Classification = { primary: DomainId; secondary: DomainId[]; evidence: string[]; basis: "affected component" | "description" | "insufficient evidence" };
export const CLASSIFICATION_VERSION = 4;
const rules: { domain: DomainId; pattern: RegExp; weight: number }[] = [
  { domain: "databases", pattern: /\b(postgresql|postgres|mysql|mariadb|mongodb|sqlite|redis|cassandra|elasticsearch|sql server|oracle database|couchdb|neo4j)\b/i, weight: 20 },
  { domain: "mobile", pattern: /\b(android|ipados|iphone os|apple ios|watchos|mobile application|mobile app)\b/i, weight: 18 },
  { domain: "cloud", pattern: /\b(kubernetes|kubelet|docker|containerd|runc|hypervisor|vmware|esxi|vcenter|virtualbox|openstack|xen|qemu|cloud foundry)\b/i, weight: 17 },
  { domain: "os", pattern: /\b(linux kernel|windows|macos|freebsd|openbsd|netbsd|ubuntu|debian|red hat enterprise linux|suse linux|operating system)\b/i, weight: 16 },
  { domain: "hardware", pattern: /\b(microcode|processor|chipset|cpu|system on chip|trusted platform module|uefi|bios|intel sgx)\b/i, weight: 15 },
  { domain: "networking", pattern: /\b(router|routing|firewall|fortios|fortigate|pan os|junos|ios xe|ios xr|cisco ios|network switch|vpn gateway|openssh|bind9|dns server|load balancer)\b/i, weight: 14 },
  { domain: "libraries", pattern: /\b(openssl|libssl|libxml|libpng|zlib|curl|libcurl|libssh|glibc|react|next js|node js|npm|pip|django|rails|spring framework|log4j|maven|gradle|jenkins|gitlab|github actions|git|gcc|llvm|development tool|software library)\b/i, weight: 13 },
  { domain: "web", pattern: /\b(wordpress|drupal|joomla|nginx|apache http|httpd|tomcat|confluence|jira|web application|web server|content management|web portal|woocommerce|magento|web browser|chromium|firefox|safari)\b/i, weight: 12 },
  { domain: "embedded", pattern: /\b(iot|embedded|ip camera|smart camera|smart lock|smart home|industrial controller|plc|esp32|zephyr|freertos|printer firmware|device firmware)\b/i, weight: 11 },
];
export function classifyRecord(record: CveRecord): Classification {
  const vulnerable = record.affectedConfigurations.filter((c) => c.vulnerable === true);
  const candidates = vulnerable.length ? vulnerable : record.affectedConfigurations.filter((c) => c.vulnerable !== false);
  const components = record.affectedConfigurations.length ? candidates.map((c) => c.product) : record.products;
  const clean = (s: string) => s.replace(/[_.\/-]/g, " ");
  const componentMatches = rules.flatMap((rule) => { const evidence = components.find((component) => rule.pattern.test(clean(component))); return evidence ? [{ ...rule, evidence: `Affected component: ${evidence}` }] : []; });
  const descriptionMatches = rules.flatMap((rule) => { const match = clean(record.description).match(rule.pattern); return match ? [{ ...rule, evidence: `NVD description mentions “${match[0]}”` }] : []; });
  const matches = (componentMatches.length ? componentMatches : descriptionMatches).sort((a, b) => b.weight - a.weight);
  if (!matches.length) {
    const cpeParts = new Set(
      vulnerable
        .map((configuration) => configuration.criteria?.match(/^cpe:2\.3:([aoh]):/)?.[1])
        .filter(Boolean),
    );
    if (cpeParts.size === 1 && cpeParts.has("o")) {
      return {
        primary: "os",
        secondary: [],
        evidence: ["NVD identifies the affected product type as an operating system"],
        basis: "affected component",
      };
    }
    return { primary: "unclassified", secondary: [], evidence: [], basis: "insufficient evidence" };
  }
  return { primary: matches[0].domain, secondary: [...new Set(matches.slice(1).map((m) => m.domain))], evidence: matches.map((m) => m.evidence).slice(0, 4), basis: componentMatches.length ? "affected component" : "description" };
}

export const OWASP_A01 = { id: "a01", label: "A01:2025 · Broken Access Control", url: "https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/" };
// Exact CWE mappings published by OWASP A01:2025. No substring or severity-based inference.
const accessControlCwes = new Set([22,23,36,59,61,65,200,201,219,276,281,282,283,284,285,352,359,377,379,402,424,425,441,497,538,540,548,552,566,601,615,639,668,732,749,862,863,918,922,1275].map((id) => `CWE-${id}`));
export function weaknessIds(record: CveRecord) { return [...new Set(record.weaknesses.flatMap((w) => w.match(/\bCWE-\d+\b/gi) || []).map((id) => id.toUpperCase()))]; }
export function accessControlMappings(record: CveRecord) { return weaknessIds(record).filter((id) => accessControlCwes.has(id)); }
export type ResearchRecord = CveRecord & { classification: Classification; accessControlCwes: string[] };
export const enrichRecord = (record: CveRecord): ResearchRecord => ({ ...record, classification: classifyRecord(record), accessControlCwes: accessControlMappings(record) });
export const severityLabel = (severity: Severity | string) => severity === "Unknown" ? "Unscored" : severity;
export const domainLabel = (id: string) => domains.find((d) => d.id === id)?.label || "Unclassified";
export const periods = [{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "365", label: "1 year" }] as const;
export type ResearchFilters = { q: string; domain: string; severity: string; days: string; sort: string; basis: string; page: number; cwe: string; owasp: string };
export const defaultFilters: ResearchFilters = { q: "", domain: "all", severity: "all", days: "30", sort: "newest", basis: "published", page: 1, cwe: "", owasp: "" };
// A pasted or stale browser URL should recover to a usable view. The API remains strict.
export function browserResearchFilters(params: URLSearchParams): ResearchFilters {
  const choice = (key: string, values: string[], fallback: string) => { const value = params.get(key); return value !== null && values.includes(value) ? value : fallback; };
  const page = Number(params.get("page") || 1);
  const cwe = (params.get("cwe") || "").toUpperCase();
  return {
    q: (params.get("q") || "").trim().slice(0, 120),
    domain: choice("domain", ["all", ...domains.map((d) => d.id)], "all"),
    severity: choice("severity", ["all", "critical-high", "Critical", "High", "Medium", "Low", "None", "Unknown"], "all"),
    days: choice("days", ["7", "30", "365"], "30"),
    sort: choice("sort", ["newest", "modified", "severity"], "newest"),
    basis: choice("basis", ["published", "modified"], "published"),
    page: Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1,
    cwe: /^CWE-\d+$/.test(cwe) && cwe.length <= 20 ? cwe : "",
    owasp: choice("owasp", ["", "a01"], ""),
  };
}
export function indexHref(filters: Partial<ResearchFilters> = {}, cve?: string) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (String(value) !== String(defaultFilters[key as keyof ResearchFilters]) && value !== "") params.set(key, String(value)); });
  if (cve) params.set("cve", cve);
  return `/search${params.size ? `?${params}` : ""}`;
}
export function researchDate(value?: string | null, withTime = false) {
  if (!value) return "Unavailable";
  const date = new Date(/T/.test(value) && !/(Z|[+-]\d\d:\d\d)$/.test(value) ? value + "Z" : value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", ...(withTime ? { timeStyle: "short" as const } : {}) }).format(date) : "Unavailable";
}
export type CatalogScope = { count: number; lastSync: string | null; lastObserved: string | null; coverage: { offset: number; total: number; complete: boolean } | null };
export type DashboardRecord = Pick<ResearchRecord, "id" | "description" | "products" | "severity" | "score" | "published" | "lastModified" | "knownExploited">;
export type ResearchDashboard = { summary: { published: number }; domains: { id: string; count: number }[]; severities: { severity: string; count: number }[]; latest: DashboardRecord[]; scope: CatalogScope; days: string };
export type ResearchResults = { records: ResearchRecord[]; total: number; page: number; pageSize: number; domains: { id: string; count: number }[]; scope: CatalogScope };
