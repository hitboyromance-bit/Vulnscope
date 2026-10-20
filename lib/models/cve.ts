export type Severity = "Critical" | "High" | "Medium" | "Low" | "Unknown";

export type CveRecord = {
  id: string;
  description: string;
  severity: Severity;
  score: number | null;
  vector: string | null;
  published: string;
  lastModified: string;
  products: string[];
  affectedConfigurations: { product: string; versions: string; vulnerable: boolean | null }[];
  weaknesses: string[];
  references: { url: string; source: string | null }[];
  knownExploited: boolean;
  cisaActionDue: string | null;
  cisaRequiredAction: string | null;
  status: string | null;
};

type NvdCve = {
  id?: string;
  descriptions?: { lang: string; value: string }[];
  published?: string;
  lastModified?: string;
  metrics?: Record<string, { cvssData?: { baseScore?: number; baseSeverity?: string; vectorString?: string } }[]>;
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
  references?: { url: string; source?: string }[];
  cisaExploitAdd?: string;
  cisaActionDue?: string;
  cisaRequiredAction?: string;
  vulnStatus?: string;
};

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
        const parts = ((match as Record<string, string>).criteria).split(":");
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
  found: Map<string, { product: string; versions: string; vulnerable: boolean | null }>,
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

      const parts = match.criteria.split(":");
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
      found.set(`${product}|${versions}|${vulnerable}`, { product, versions, vulnerable });
    }
  }
  Object.values(record).forEach((value) => collectAffectedConfigurations(value, found));
}

function collectAffectedData(
  affected: NonNullable<NvdCve["affected"]>,
  products: Set<string>,
  configurations: Map<string, { product: string; versions: string; vulnerable: boolean | null }>,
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
          version.version,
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
  const rawSeverity = cvss?.baseSeverity?.toUpperCase();
  const severity: Severity =
    rawSeverity === "CRITICAL" || (score !== null && score >= 9)
      ? "Critical"
      : rawSeverity === "HIGH" || (score !== null && score >= 7)
        ? "High"
        : rawSeverity === "MEDIUM" || (score !== null && score >= 4)
          ? "Medium"
          : rawSeverity === "LOW" || (score !== null && score > 0)
            ? "Low"
            : "Unknown";

  const products = new Set<string>();
  collectCpeProducts(cve.configurations, products);
  const affectedConfigurations = new Map<
    string,
    { product: string; versions: string; vulnerable: boolean | null }
  >();
  collectAffectedConfigurations(cve.configurations, affectedConfigurations);
  collectAffectedData(cve.affected ?? [], products, affectedConfigurations);

  return {
    id: cve.id ?? "Unknown CVE",
    description: cve.descriptions?.find((item) => item.lang === "en")?.value ?? "No English description is available.",
    severity,
    score,
    vector: cvss?.vectorString ?? null,
    published: cve.published ?? "",
    lastModified: cve.lastModified ?? "",
    products: [...products].slice(0, 8),
    affectedConfigurations: [...affectedConfigurations.values()].slice(0, 20),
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
      .map((reference) => ({ url: reference.url, source: reference.source ?? null })),
    knownExploited: Boolean(cve.cisaExploitAdd),
    cisaActionDue: cve.cisaActionDue ?? null,
    cisaRequiredAction: cve.cisaRequiredAction ?? null,
    status: cve.vulnStatus ?? null,
  };
}
