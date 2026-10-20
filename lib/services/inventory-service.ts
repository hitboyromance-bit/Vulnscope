import type { InventoryAsset } from "@/lib/models/inventory";

const STORAGE_KEY = "vulnscope.inventory";
const validCriticalities = ["critical", "high", "medium", "low"];

export function readInventory(): InventoryAsset[] {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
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
    window.localStorage.removeItem(STORAGE_KEY);
    console.error("Saved inventory could not be read:", error);
    return [];
  }
}

export function saveInventory(assets: InventoryAsset[]) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(assets));
}

export function parseInventoryImport(value: unknown): InventoryAsset[] {
  if (!Array.isArray(value) || value.length > 500) {
    throw new Error("Import a JSON array containing no more than 500 assets.");
  }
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
    return {
      id: typeof asset.id === "string" ? asset.id : crypto.randomUUID(),
      vendor,
      product,
      version,
      environment,
      criticality,
      addedAt: typeof asset.addedAt === "string" ? asset.addedAt : new Date().toISOString(),
    };
  });
}
