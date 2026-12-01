import type { InventoryAsset } from "@/lib/models/inventory";
import { saveLocalValue } from "@/lib/services/workspace-sync-service";

const STORAGE_KEY = "vulnscope.inventory";
const validCriticalities = ["critical", "high", "medium", "low"];

export function readInventory(): InventoryAsset[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error("Saved inventory must be an array.");
    return parsed.filter((entry): entry is InventoryAsset => (
      entry &&
      typeof entry.id === "string" &&
      typeof entry.vendor === "string" &&
      typeof entry.product === "string" &&
      typeof entry.version === "string" &&
      typeof entry.environment === "string" &&
      validCriticalities.includes(entry.criticality) &&
      typeof entry.addedAt === "string"
    ));
  } catch (error) {
    console.error("Saved inventory could not be read:", error);
    return [];
  }
}

export function saveInventory(assets: InventoryAsset[]) {
  saveLocalValue(STORAGE_KEY, assets);
}

export function parseInventoryImport(value: unknown): InventoryAsset[] {
  if (!Array.isArray(value) || value.length > 500) {
    throw new Error("Import a JSON array containing no more than 500 assets.");
  }
  const identifiers = new Set<string>();
  return value.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Asset ${index + 1} must be a JSON object.`);
    }
    const asset = entry as Record<string, unknown>;
    const vendor = typeof asset.vendor === "string" ? asset.vendor.trim() : "";
    const product = typeof asset.product === "string" ? asset.product.trim() : "";
    const version = typeof asset.version === "string" ? asset.version.trim() : "";
    const environment = typeof asset.environment === "string" ? asset.environment.trim() : "";
    if (!vendor || !product || vendor.length > 120 || product.length > 120 ||
      version.length > 80 || environment.length > 80) {
      throw new Error(`Asset ${index + 1} needs a vendor and product; values must fit the supported lengths.`);
    }
    const criticality = validCriticalities.includes(String(asset.criticality))
      ? asset.criticality as InventoryAsset["criticality"]
      : "medium";
    let id = typeof asset.id === "string" && asset.id.trim().length > 0 && asset.id.length <= 100 ? asset.id : crypto.randomUUID();
    if (identifiers.has(id)) id = crypto.randomUUID();
    identifiers.add(id);
    return {
      id,
      vendor,
      product,
      version,
      environment,
      criticality,
      ...(typeof asset.cpe === "string" && asset.cpe.length <= 500 ? { cpe: asset.cpe } : {}),
      addedAt: typeof asset.addedAt === "string" && Number.isFinite(Date.parse(asset.addedAt)) ? new Date(asset.addedAt).toISOString() : new Date().toISOString(),
    };
  });
}

export function mergeInventoryAssets(current: InventoryAsset[], imported: InventoryAsset[]) {
  const key = (asset: InventoryAsset) => [asset.vendor, asset.product, asset.version, asset.environment].map((value) => value.trim().toLowerCase()).join("|");
  const existing = new Set(current.map(key)); const identifiers = new Set(current.map((a) => a.id));
  const unique = imported.filter((asset) => { const value = key(asset); if (existing.has(value)) return false; existing.add(value); return true; }).map((asset) => {
    const id = identifiers.has(asset.id) ? crypto.randomUUID() : asset.id; identifiers.add(id); return { ...asset, id };
  });
  if (current.length + unique.length > 500) throw new Error(`This import would exceed the 500-asset limit. Remove assets or import a smaller file; nothing was imported.`);
  return [...unique, ...current];
}
