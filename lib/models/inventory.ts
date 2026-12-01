import type { AffectedConfiguration, CveRecord } from "@/lib/models/cve";

export type InventoryAsset = {
  id: string;
  vendor: string;
  product: string;
  version: string;
  environment: string;
  criticality: "critical" | "high" | "medium" | "low";
  addedAt: string;
  cpe?: string;
};

export type InventoryMatch = {
  asset: InventoryAsset;
  record: CveRecord;
  certainty: "affected" | "potential";
  configuration: string;
};

const normalizeName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

export function compareVersions(left: string, right: string): number | null {
  if (left.trim().toLowerCase() === right.trim().toLowerCase()) return 0;
  const parse = (value: string) => value.trim().match(/^v?(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/i);
  const parsedA = parse(left);
  const parsedB = parse(right);
  if (!parsedA || !parsedB) return null;
  const a = parsedA[1].split(".").map(Number);
  const b = parsedB[1].split(".").map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const partA = a[index] ?? 0;
    const partB = b[index] ?? 0;
    if (partA !== partB) return partA < partB ? -1 : 1;
  }
  const preA = parsedA[2]?.split("."); const preB = parsedB[2]?.split(".");
  if (!preA && !preB) return 0;
  if (!preA) return 1;
  if (!preB) return -1;
  for (let index = 0; index < Math.max(preA.length, preB.length); index++) {
    const partA = preA[index]; const partB = preB[index];
    if (partA === undefined) return -1; if (partB === undefined) return 1; if (partA === partB) continue;
    const numericA = /^\d+$/.test(partA); const numericB = /^\d+$/.test(partB);
    if (numericA && numericB) return Number(partA) < Number(partB) ? -1 : 1;
    if (numericA !== numericB) return numericA ? -1 : 1;
    return partA < partB ? -1 : 1;
  }
  return 0;
}

export function versionInRange(version: string, range: string, configuration?: AffectedConfiguration): boolean | null {
  const boundaries = [[configuration?.versionStartIncluding, ">="], [configuration?.versionStartExcluding, ">"], [configuration?.versionEndIncluding, "<="], [configuration?.versionEndExcluding, "<"]] as const;
  if (boundaries.some(([bound]) => bound !== undefined)) {
    for (const [bound, operator] of boundaries) {
      if (bound === undefined) continue;
      const comparison = compareVersions(version, bound); if (comparison === null) return null;
      if ((operator === ">=" && comparison < 0) || (operator === ">" && comparison <= 0) || (operator === "<=" && comparison > 0) || (operator === "<" && comparison >= 0)) return false;
    }
    return true;
  }
  const exact = range.match(/^Version\s+(.+)$/i);
  if (exact) {
    const comparison = compareVersions(version, exact[1]);
    return comparison === null ? null : comparison === 0;
  }
  if (!range || /not specified|unknown/i.test(range)) return null;

  const inclusive = range.match(/^(?:Versions?\s+)?(v?\d+(?:\.\d+)*(?:-[\w.]+)?)\s*[–—]\s*(v?\d+(?:\.\d+)*(?:-[\w.]+)?)$/i);
  if (inclusive) {
    const start = compareVersions(version, inclusive[1]); const end = compareVersions(version, inclusive[2]);
    return start === null || end === null ? null : start >= 0 && end <= 0;
  }

  const startingVersion = range.match(/^(≥|≤|>|<)?\s*([^\s–,]+)\s+–/);
  if (startingVersion) {
    const comparison = compareVersions(version, startingVersion[2]);
    if (comparison === null) return null;
    if (comparison < 0 || (comparison === 0 && startingVersion[1] === ">")) return false;
  }

  const constraints = [...range.matchAll(/(≥|≤|>|<)\s*([^\s,–]+)/g)];
  if (constraints.length) {
    for (const [, operator, bound] of constraints) {
      const comparison = compareVersions(version, bound);
      if (comparison === null) return null;
      if (operator === "≥" && comparison < 0) return false;
      if (operator === ">" && comparison <= 0) return false;
      if (operator === "≤" && comparison > 0) return false;
      if (operator === "<" && comparison >= 0) return false;
    }
    return true;
  }
  return null;
}

export function matchInventoryAsset(asset: InventoryAsset, record: CveRecord): InventoryMatch | null {
  if (record.status?.toLowerCase() === "rejected") return null;
  const vendor = normalizeName(asset.vendor);
  const product = normalizeName(asset.product);
  const configurations = record.affectedConfigurations.flatMap((configuration) => {
    if (configuration.vulnerable === false) return [];
    const [configurationVendor, configurationProduct] = configuration.product.split("/").map(normalizeName);
    if (configurationVendor !== vendor) return [];
    const exactProduct = configurationProduct === product;
    const similarProduct = Math.min(configurationProduct.length, product.length) >= 5 &&
      (configurationProduct.includes(product) || product.includes(configurationProduct));
    return exactProduct || similarProduct ? [{ ...configuration, productExact: exactProduct }] : [];
  });

  if (!configurations.length) return null;
  let uncertainConfiguration = "";
  for (const configuration of configurations) {
    if (!configuration.productExact) {
      uncertainConfiguration ||= configuration.versions;
      continue;
    }
    if (!asset.version.trim()) {
      uncertainConfiguration ||= configuration.versions;
      continue;
    }
    const affected = versionInRange(asset.version, configuration.versions, configuration);
    if (affected === true && configuration.vulnerable === true) {
      return { asset, record, certainty: "affected", configuration: configuration.versions };
    }
    if (affected === null || (affected && configuration.vulnerable === null)) uncertainConfiguration ||= configuration.versions;
  }
  return uncertainConfiguration
    ? { asset, record, certainty: "potential", configuration: uncertainConfiguration }
    : null;
}

export function findInventoryMatches(assets: InventoryAsset[], records: CveRecord[]): InventoryMatch[] {
  return assets.flatMap((asset) =>
    records.flatMap((record) => {
      const match = matchInventoryAsset(asset, record);
      return match ? [match] : [];
    }),
  ).sort((a, b) =>
    Number(b.certainty === "affected") - Number(a.certainty === "affected") ||
    Number(b.record.knownExploited) - Number(a.record.knownExploited) ||
    (b.record.score ?? 0) - (a.record.score ?? 0),
  );
}
