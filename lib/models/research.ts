import type { CveRecord, Severity } from "@/lib/models/cve";
import { subcategories, subcategoryFor, type SubcategoryId } from "@/lib/models/research-subcategories";

export const domains = [
  { id: "web", label: "Web Applications", icon: "globe", description: "Browsers, web servers, applications, and content platforms" },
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
export type Classification = { primary: DomainId; secondary: DomainId[]; subcategories: SubcategoryId[]; evidence: string[]; basis: "affected component" | "description" | "insufficient evidence" };
export const CLASSIFICATION_VERSION = 7;
const clean = (text: string) => text.replace(/[_.\/-]/g, " ");
const productRules = subcategories.filter((rule) => "product" in rule);
const descriptionRules = subcategories.filter((rule) => "description" in rule);
function productNames(product: string) {
  return product.split(/\s+\/\s+/).reverse().map((part) => clean(part).trim().replace(/\s+/g, " "));
}
function productCategory(product: string) {
  const [name, vendor] = productNames(product);
  const qualified = vendor ? `${vendor} ${name}` : name;
  return productRules.find(({ product }) => product.test(name) || (vendor && product.test(qualified)));
}
const rules: { domain: DomainId; pattern: RegExp; weight: number }[] = [
  { domain: "databases", pattern: /\b(postgresql|postgres|mysql|mariadb|mongodb|sqlite|redis|cassandra|elasticsearch|sql server|oracle database|couchdb|neo4j)\b/i, weight: 20 },
  { domain: "mobile", pattern: /\b(android|ipados|iphone os|apple ios|watchos|mobile application|mobile app)\b/i, weight: 18 },
  { domain: "cloud", pattern: /\b(kubernetes|kubelet|docker|containerd|runc|hypervisor|vmware|esxi|vcenter|virtualbox|openstack|xen|qemu|cloud foundry)\b/i, weight: 17 },
  { domain: "os", pattern: /\b(linux kernel|windows|macos|chrome os|freebsd|openbsd|netbsd|ubuntu|debian|red hat enterprise linux|suse linux|operating system)\b/i, weight: 16 },
  { domain: "hardware", pattern: /\b(microcode|processor|chipset|cpu|system on chip|trusted platform module|uefi|bios|intel sgx)\b/i, weight: 15 },
  { domain: "networking", pattern: /\b(router|routing|firewall|fortios|fortigate|pan os|junos|ios xe|ios xr|cisco ios|network switch|vpn gateway|openssh|bind9|dns server|load balancer)\b/i, weight: 14 },
  { domain: "libraries", pattern: /\b(openssl|libssl|libxml|libpng|zlib|curl|libcurl|libssh|glibc|react|next js|node js|npm|pip|django|rails|spring framework|log4j|maven|gradle|jenkins|gitlab|github actions|git|gcc|llvm|development tool|software library)\b/i, weight: 13 },
  { domain: "web", pattern: /\b(wordpress|drupal|joomla|nginx|apache http|httpd|tomcat|confluence|jira|web application|web server|content management|web portal|woocommerce|magento|web browser|chromium|firefox|safari)\b/i, weight: 12 },
  { domain: "embedded", pattern: /\b(iot|embedded|ip camera|smart camera|smart lock|smart home|industrial controller|plc|esp32|zephyr|freertos|printer firmware|device firmware)\b/i, weight: 11 },
];
export function classifyRecord(record: CveRecord): Classification {
  const vulnerable = record.affectedConfigurations.filter((c) => c.vulnerable === true);
  const candidates = vulnerable.length ? vulnerable : record.affectedConfigurations.filter((c) => c.vulnerable !== false);
  const components = (record.affectedConfigurations.length ? candidates.map((c) => c.product) : record.products)
    .filter((product) => !/^(?:\s*|\*|\?|unknown|unspecified|not specified|n ?a|none|undefined|null|unknown product|product unspecified)$/i.test(productNames(product)[0]));
  const componentMatches = rules.flatMap((rule) => { const evidence = components.find((component) => rule.pattern.test(clean(component))); return evidence ? [{ ...rule, evidence: `Affected component: ${evidence}` }] : []; });
  const productMatches = components.flatMap((component) => {
    const category = productCategory(component);
    return category ? [{ ...category, evidence: `Affected component: ${component}` }] : [];
  });
  const componentTypes = new Set(vulnerable.flatMap(({ criteria }) => criteria?.match(/^cpe:2\.3:([aoh]):/)?.[1] || []));
  const typeDomain = componentTypes.size === 1 && componentTypes.has("o") ? "os" : componentTypes.size === 1 && componentTypes.has("h") ? "hardware" : undefined;
  const componentDomain = componentMatches[0]?.domain ?? typeDomain;
  const matchedCategories = productMatches.length || (record.affectedConfigurations.length > 0 && !candidates.length)
    ? productMatches
    : categoriesFromDescription(record, componentDomain);
  if (matchedCategories.length) {
    const primary = productMatches.length
      ? componentMatches.find(({ domain }) => productMatches.some((category) => category.domain === domain))?.domain ?? matchedCategories[0].domain
      : matchedCategories[0].domain;
    const primaryMatches = matchedCategories.filter(({ domain }) => domain === primary);
    return {
      primary,
      secondary: [...new Set([...componentMatches, ...matchedCategories].map(({ domain }) => domain))].filter((domain) => domain !== primary),
      subcategories: [...new Set(primaryMatches.map(({ id }) => id))],
      evidence: [...new Set(primaryMatches.map(({ evidence }) => evidence))].slice(0, 4),
      basis: productMatches.length ? "affected component" : "description",
    };
  }
  const descriptionMatches = rules.flatMap((rule) => { const match = clean(record.description).match(rule.pattern); return match ? [{ ...rule, evidence: `NVD description mentions “${match[0]}”` }] : []; });
  const matches = (componentMatches.length ? componentMatches : descriptionMatches).sort((a, b) => b.weight - a.weight);
  if (!matches.length) {
    if (typeDomain) {
      return {
        primary: typeDomain,
        secondary: [],
        subcategories: [],
        evidence: [`NVD identifies the affected product type as ${typeDomain === "os" ? "an operating system" : "hardware"}`],
        basis: "affected component",
      };
    }
    return { primary: "unclassified", secondary: [], subcategories: [components.length ? "product-listed" : "product-unspecified"], evidence: [], basis: "insufficient evidence" };
  }
  return { primary: matches[0].domain, secondary: [...new Set(matches.slice(1).map((m) => m.domain))], subcategories: [], evidence: matches.map((m) => m.evidence).slice(0, 4), basis: componentMatches.length ? "affected component" : "description" };
}

function categoriesFromDescription(record: CveRecord, componentDomain?: DomainId) {
  const excluded = new Set<SubcategoryId | undefined>(record.affectedConfigurations.filter(({ vulnerable }) => vulnerable === false).map(({ product }) => productCategory(product)?.id));
  const named = [...record.description.matchAll(/\b(?:in|affects?) (?:the )?([^\n;.!?]{1,90}?) (?=(?:before|prior to|through|versions?|up to|allows?|contains?|is vulnerable)\b)/gi)];
  const permits = (category: { domain: DomainId; id: SubcategoryId }) => (!componentDomain || category.domain === componentDomain) && !excluded.has(category.id);
  return [
    ...descriptionRules.flatMap((category) => {
      const match = permits(category) && record.description.match(category.description);
      return match ? [{ ...category, evidence: `NVD description: “${match[0]}”` }] : [];
    }),
    ...named.flatMap((match) => {
      const category = productCategory(match[1]);
      return category && permits(category) ? [{ ...category, evidence: `NVD description: “${match[1]}”` }] : [];
    }),
  ];
}

export const OWASP_A01 = { id: "a01", label: "A01:2025 · Broken Access Control", url: "https://top10.owasp.org/2025/A01_2025-Broken_Access_Control/" };
// Exact CWE mappings published by OWASP A01:2025. No substring or severity-based inference.
const accessControlCwes = new Set([22,23,36,59,61,65,200,201,219,276,281,282,283,284,285,352,359,377,379,402,424,425,441,497,538,540,548,552,566,601,615,639,668,732,749,862,863,918,922,1275].map((id) => `CWE-${id}`));
export function weaknessIds(record: CveRecord) { return [...new Set(record.weaknesses.flatMap((w) => w.match(/\bCWE-\d+\b/gi) || []).map((id) => id.toUpperCase()))]; }
export function accessControlMappings(record: CveRecord) { return weaknessIds(record).filter((id) => accessControlCwes.has(id)); }
export type ResearchRecord = CveRecord & { classification: Classification & { webCategories: SubcategoryId[] }; accessControlCwes: string[] };
export function enrichRecord(record: CveRecord): ResearchRecord {
  const classification = classifyRecord(record);
  return { ...record, classification: { ...classification, webCategories: classification.primary === "web" ? classification.subcategories : [] }, accessControlCwes: accessControlMappings(record) };
}
export const severityLabel = (severity: Severity | string) => severity === "Unknown" ? "Unscored" : severity;
export const domainLabel = (id: string) => domains.find((d) => d.id === id)?.label || "Unclassified";
export const subcategoryLabel = (id: SubcategoryId) => subcategoryFor(id)?.label ?? "";
export const periods = [{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "365", label: "1 year" }] as const;
export type ResearchFilters = { q: string; domain: string; subcategory: SubcategoryId | ""; severity: string; days: string; sort: string; basis: string; page: number; cwe: string; owasp: string };
export const defaultFilters: ResearchFilters = { q: "", domain: "all", subcategory: "", severity: "all", days: "30", sort: "newest", basis: "published", page: 1, cwe: "", owasp: "" };
// A pasted or stale browser URL should recover to a usable view. The API remains strict.
export function browserResearchFilters(params: URLSearchParams): ResearchFilters {
  const choice = (key: string, values: string[], fallback: string) => { const value = params.get(key); return value !== null && values.includes(value) ? value : fallback; };
  const page = Number(params.get("page") || 1);
  const cwe = (params.get("cwe") || "").toUpperCase();
  const domain = choice("domain", ["all", ...domains.map((d) => d.id)], "all");
  const category = subcategoryFor(params.get("subcategory") || "");
  const subcategory = category && (domain === "all" || domain === category.domain) ? category.id : "";
  return {
    q: (params.get("q") || "").trim().slice(0, 120),
    domain: category && subcategory ? category.domain : domain,
    subcategory,
    severity: choice("severity", ["all", "critical-high", "Critical", "High", "Medium", "Low", "None", "Unknown"], "all"),
    days: choice("days", ["7", "30", "365"], "30"),
    sort: choice("sort", ["newest", "modified", "severity"], "newest"),
    basis: choice("basis", ["published", "modified"], "published"),
    page: Number.isInteger(page) && page >= 1 && page <= 100000 ? page : 1,
    cwe: /^CWE-\d+$/.test(cwe) && cwe.length <= 20 ? cwe : "",
    owasp: choice("owasp", ["", "a01"], ""),
  };
}
export const chatbotParams = ["chat", "chatCves", "chatQuestion"] as const;

export function indexHref(filters: Partial<ResearchFilters> = {}, cve?: string, context?: URLSearchParams) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (String(value) !== String(defaultFilters[key as keyof ResearchFilters]) && value !== "") params.set(key, String(value)); });
  if (cve) params.set("cve", cve);
  for (const key of ["panel", "invite", ...chatbotParams]) {
    const value = context?.get(key);
    if (value) params.set(key, value);
  }
  return resultsHref(params);
}

export function resultsHref(params: URLSearchParams) {
  return researchHref("/results", params);
}

export function researchHref(path: string, params: URLSearchParams) {
  return params.size ? `${path}?${params}` : path;
}

export function chatbotHref(current: URLSearchParams, cves = "", question = "", path = "/") {
  const params = new URLSearchParams(current);
  params.set("chat", "1");
  if (cves) params.set("chatCves", cves);
  else params.delete("chatCves");
  if (question) params.set("chatQuestion", question);
  else params.delete("chatQuestion");
  return researchHref(path, params);
}

export function legacyChatbotHref(params: URLSearchParams) {
  const current = new URLSearchParams(params);
  for (const key of ["view", "cve", "cves", "question"]) current.delete(key);
  return chatbotHref(current, params.get("cves") || params.get("cve") || "", params.get("question") || "");
}
export function researchDate(value?: string | null, withTime = false) {
  if (!value) return "Unavailable";
  const date = new Date(/T/.test(value) && !/(Z|[+-]\d\d:\d\d)$/.test(value) ? value + "Z" : value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", ...(withTime ? { timeStyle: "short" as const } : {}) }).format(date) : "Unavailable";
}
export type CatalogScope = { count: number; lastSync: string | null; lastObserved: string | null; coverage: { offset: number; total: number; complete: boolean } | null };
export type DashboardRecord = Pick<ResearchRecord, "id" | "description" | "products" | "severity" | "score" | "published" | "lastModified" | "knownExploited">;
export type SubcategoryCount = { id: SubcategoryId; count: number };
export type ResearchDashboard = { summary: { published: number }; domains: { id: string; count: number }[]; subcategories: SubcategoryCount[]; webCategories: SubcategoryCount[]; severities: { severity: string; count: number }[]; latest: DashboardRecord[]; scope: CatalogScope; days: string };
export type ResearchResults = { records: ResearchRecord[]; total: number; page: number; pageSize: number; domains: { id: string; count: number }[]; subcategories: SubcategoryCount[]; webCategories: SubcategoryCount[]; scope: CatalogScope };
