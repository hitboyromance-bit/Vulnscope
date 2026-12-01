export type Severity = "Critical" | "High" | "Medium" | "Low" | "None" | "Unknown";

export type AffectedConfiguration = { product: string; versions: string; vulnerable: boolean | null; criteria?: string; versionStartIncluding?: string; versionStartExcluding?: string; versionEndIncluding?: string; versionEndExcluding?: string };
export type CveRecord = {
  id: string;
  description: string;
  severity: Severity;
  score: number | null;
  vector: string | null;
  cvssVersion?: string | null;
  scoringSource?: string | null;
  published: string;
  lastModified: string;
  products: string[];
  affectedConfigurations: AffectedConfiguration[];
  weaknesses: string[];
  references: { url: string; source: string | null; tags?: string[] }[];
  knownExploited: boolean;
  cisaActionDue: string | null;
  cisaRequiredAction: string | null;
  status: string | null;
};

export function correctLegacySeverity(record: CveRecord): CveRecord {
  const v2 = record.cvssVersion?.startsWith("2") || /(?:^|\/)Au:/.test(record.vector || "");
  const severity = record.score === 0 ? v2 ? "Low" : "None" : v2 && record.severity === "Critical" ? "High" : record.severity;
  return severity === record.severity ? record : { ...record, severity };
}

type NvdCve = {
  id?: string;
  descriptions?: { lang: string; value: string }[];
  published?: string;
  lastModified?: string;
  metrics?: Record<string, { source?: string; type?: string; cvssData?: { version?: string; baseScore?: number; baseSeverity?: string; vectorString?: string } }[]>;
  weaknesses?: { description?: { lang: string; value: string }[] }[];
  configurations?: unknown[];
  affected?: {
    affectedData?: {
      vendor?: string;
      product?: string;
      versions?: {
        version?: string;
        lessThan?: string;
        lessThanOrEqual?: string;
        status?: string;
      }[];
    }[];
  }[];
  references?: { url: string; source?: string; tags?: string[] }[];
  cisaExploitAdd?: string;
  cisaActionDue?: string;
  cisaRequiredAction?: string;
  vulnStatus?: string;
};

function splitCpe(value: string) {
  const parts = [""]; let escaped = false;
  for (const character of value) {
    if (character === ":" && !escaped) parts.push("");
    else parts[parts.length - 1] += character;
    escaped = character === "\\" && !escaped;
  }
  return parts;
}
function collectCpeProducts(input: unknown, found: Set<string>) {
  if (!input || typeof input !== "object") return;
  if (Array.isArray(input)) {
    input.forEach((entry) => collectCpeProducts(entry, found));
    return;
  }

  const record = input as Record<string, unknown>;
  if (Array.isArray(record.cpeMatch)) {
    for (const match of record.cpeMatch) {
      if (match && typeof match === "object" && typeof (match as Record<string, unknown>).criteria === "string") {
        const parts = splitCpe((match as Record<string, string>).criteria);
        if (parts.length > 5 && parts[3] !== "*" && parts[4] !== "*") {
          const clean = (part: string) => part.replaceAll("_", " ").replaceAll("\\:", ":");
          found.add(`${clean(parts[3])} / ${clean(parts[4])}`);
        }
      }
    }
  }
  Object.values(record).forEach((value) => collectCpeProducts(value, found));
}

function collectAffectedConfigurations(
  input: unknown,
  found: Map<string, AffectedConfiguration>,
) {
  if (!input || typeof input !== "object") return;
  if (Array.isArray(input)) {
    input.forEach((entry) => collectAffectedConfigurations(entry, found));
    return;
  }

  const record = input as Record<string, unknown>;
  if (Array.isArray(record.cpeMatch)) {
    for (const entry of record.cpeMatch) {
      if (!entry || typeof entry !== "object") continue;
      const match = entry as Record<string, unknown>;
      if (typeof match.criteria !== "string") continue;

      const parts = splitCpe(match.criteria);
      if (parts.length <= 5 || parts[3] === "*" || parts[4] === "*") continue;
      const clean = (part: string) => part.replaceAll("_", " ").replaceAll("\\:", ":");
      const product = `${clean(parts[3])} / ${clean(parts[4])}`;
      const bounds = [
        typeof match.versionStartIncluding === "string" ? `≥ ${match.versionStartIncluding}` : "",
        typeof match.versionStartExcluding === "string" ? `> ${match.versionStartExcluding}` : "",
        typeof match.versionEndIncluding === "string" ? `≤ ${match.versionEndIncluding}` : "",
        typeof match.versionEndExcluding === "string" ? `< ${match.versionEndExcluding}` : "",
      ].filter(Boolean);
      const exactVersion = parts[5] && parts[5] !== "*" && parts[5] !== "-"
        ? `Version ${clean(parts[5])}`
        : "";
      const versions = bounds.length ? bounds.join(", ") : exactVersion || "Version range not specified";
      const vulnerable = typeof match.vulnerable === "boolean" ? match.vulnerable : null;
      found.set(`${product}|${versions}|${vulnerable}`, { product, versions, vulnerable, criteria: match.criteria,
        versionStartIncluding: typeof match.versionStartIncluding === "string" ? match.versionStartIncluding : undefined,
        versionStartExcluding: typeof match.versionStartExcluding === "string" ? match.versionStartExcluding : undefined,
        versionEndIncluding: typeof match.versionEndIncluding === "string" ? match.versionEndIncluding : undefined,
        versionEndExcluding: typeof match.versionEndExcluding === "string" ? match.versionEndExcluding : undefined });
    }
  }
  Object.values(record).forEach((value) => collectAffectedConfigurations(value, found));
}

function collectAffectedData(
  affected: NonNullable<NvdCve["affected"]>,
  products: Set<string>,
  configurations: Map<string, AffectedConfiguration>,
) {
  for (const entry of affected) {
    for (const item of entry.affectedData ?? []) {
      const vendor = item.vendor?.replaceAll("_", " ").trim();
      const name = item.product?.replaceAll("_", " ").trim();
      if (!vendor || !name || vendor.toLowerCase() === "n/a" || name.toLowerCase() === "n/a") continue;
      const product = `${vendor} / ${name}`;
      products.add(product);
      for (const version of item.versions ?? []) {
        const bounds = [
          version.version && !["*", "-"].includes(version.version) ? (version.lessThan || version.lessThanOrEqual ? `≥ ${version.version}` : `Version ${version.version}`) : "",
          version.lessThan ? `< ${version.lessThan}` : "",
          version.lessThanOrEqual ? `≤ ${version.lessThanOrEqual}` : "",
        ].filter(Boolean);
        const versionRange = bounds.length ? bounds.join(" – ") : "Version range not specified";
        const status = version.status?.toLowerCase();
        const vulnerable = status === "affected" ? true : status === "unaffected" ? false : null;
        configurations.set(`${product}|${versionRange}|${vulnerable}`, {
          product,
          versions: versionRange,
          vulnerable,
          versionStartIncluding: version.version && !["*", "-"].includes(version.version) && (version.lessThan || version.lessThanOrEqual) ? version.version : undefined,
          versionEndExcluding: version.lessThan,
          versionEndIncluding: version.lessThanOrEqual,
        });
      }
      if (!item.versions?.length) {
        configurations.set(`${product}|Version range not specified|true`, {
          product,
          versions: "Version range not specified",
          vulnerable: true,
        });
      }
    }
  }
}

export function normalizeCve(cve: NvdCve): CveRecord {
  const metric =
    cve.metrics?.cvssMetricV40?.[0] ??
    cve.metrics?.cvssMetricV31?.[0] ??
    cve.metrics?.cvssMetricV30?.[0] ??
    cve.metrics?.cvssMetricV2?.[0];
  const cvss = metric?.cvssData;
  const score = typeof cvss?.baseScore === "number" ? cvss.baseScore : null;
  const cvssVersion = cvss?.version ?? (cvss?.vectorString?.match(/^CVSS:([\d.]+)/)?.[1] || (metric && cve.metrics?.cvssMetricV2?.includes(metric) ? "2.0" : null));
  const isV2 = cvssVersion?.startsWith("2");
  const rawSeverity = cvss?.baseSeverity?.toUpperCase();
  const severity: Severity =
    isV2 && score !== null ? score >= 7 ? "High" : score >= 4 ? "Medium" : "Low" : rawSeverity === "CRITICAL" || (score !== null && score >= 9)
      ? "Critical"
      : rawSeverity === "HIGH" || (score !== null && score >= 7)
        ? "High"
        : rawSeverity === "MEDIUM" || (score !== null && score >= 4)
          ? "Medium"
          : rawSeverity === "LOW" || (score !== null && score > 0)
            ? "Low"
            : score === 0 ? "None" : "Unknown";

  const products = new Set<string>();
  collectCpeProducts(cve.configurations, products);
  const affectedConfigurations = new Map<string, AffectedConfiguration>();
  collectAffectedConfigurations(cve.configurations, affectedConfigurations);
  collectAffectedData(cve.affected ?? [], products, affectedConfigurations);

  return {
    id: cve.id ?? "Unknown CVE",
    description: cve.descriptions?.find((item) => item.lang === "en")?.value ?? "No English description is available.",
    severity,
    score,
    vector: cvss?.vectorString ?? null,
    cvssVersion,
    scoringSource: metric?.source ?? null,
    published: cve.published ?? "",
    lastModified: cve.lastModified ?? "",
    products: [...products].slice(0, 8),
    affectedConfigurations: [...affectedConfigurations.values()].slice(0, 500),
    weaknesses: (cve.weaknesses ?? [])
      .flatMap((weakness) => weakness.description ?? [])
      .filter((item) => item.lang === "en")
      .map((item) => item.value)
      .filter(Boolean)
      .slice(0, 5),
    references: (cve.references ?? [])
      .filter((reference) => {
        try {
          return ["https:", "http:"].includes(new URL(reference.url).protocol);
        } catch {
          return false;
        }
      })
      .slice(0, 8)
      .map((reference) => ({ url: reference.url, source: reference.source ?? null, tags: reference.tags })),
    knownExploited: Boolean(cve.cisaExploitAdd),
    cisaActionDue: cve.cisaActionDue ?? null,
    cisaRequiredAction: cve.cisaRequiredAction ?? null,
    status: cve.vulnStatus ?? null,
  };
}
