import type { CveRecord } from "../lib/models/cve";
import type { InventoryAsset } from "../lib/models/inventory";
export const asset: InventoryAsset = { id: "asset-1", vendor: "Acme", product: "Widget", version: "1.5.0", environment: "Test", criticality: "high", addedAt: "2026-01-01T00:00:00.000Z" };
export function cve(id = "CVE-2026-10001", changes: Partial<CveRecord> = {}): CveRecord {
  return { id, description: "Acme Widget vulnerability", severity: "High", score: 8.1, vector: null, published: new Date().toISOString(), lastModified: new Date().toISOString(), products: ["Acme / Widget"], affectedConfigurations: [{ product: "Acme / Widget", versions: ">= 1.0, < 2.0", vulnerable: true, versionStartIncluding: "1.0", versionEndExcluding: "2.0" }], weaknesses: ["CWE-79"], references: [], knownExploited: false, cisaActionDue: null, cisaRequiredAction: null, status: "Analyzed", ...changes };
}
