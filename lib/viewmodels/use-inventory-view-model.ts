"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CveRecord } from "@/lib/models/cve";
import { findInventoryMatches, type InventoryAsset, type InventoryMatch } from "@/lib/models/inventory";
import { parseInventoryImport, readInventory, saveInventory } from "@/lib/services/inventory-service";

export function useInventoryViewModel(records: CveRecord[]) {
  const [assets, setAssets] = useState<InventoryAsset[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setAssets(readInventory());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      saveInventory(assets);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save inventory in this browser.");
      console.error("Inventory could not be saved:", saveError);
    }
  }, [assets, loaded]);

  const addAsset = useCallback((asset: Omit<InventoryAsset, "id" | "addedAt">) => {
    setError("");
    setAssets((current) => [{
      ...asset,
      id: crypto.randomUUID(),
      addedAt: new Date().toISOString(),
    }, ...current]);
  }, []);

  const removeAsset = useCallback((id: string) => {
    setAssets((current) => current.filter((asset) => asset.id !== id));
  }, []);

  const updateAsset = useCallback((
    id: string,
    changes: Partial<Omit<InventoryAsset, "id" | "addedAt">>,
  ) => {
    setAssets((current) => current.map((asset) => asset.id === id ? { ...asset, ...changes } : asset));
  }, []);

  const importAssets = useCallback((json: string) => {
    try {
      const imported = parseInventoryImport(JSON.parse(json));
      setAssets((current) => {
        const existing = new Set(current.map((asset) =>
          `${asset.vendor.toLowerCase()}|${asset.product.toLowerCase()}|${asset.version.toLowerCase()}`,
        ));
        const unique = imported.filter((asset) => {
          const key = `${asset.vendor.toLowerCase()}|${asset.product.toLowerCase()}|${asset.version.toLowerCase()}`;
          if (existing.has(key)) return false;
          existing.add(key);
          return true;
        });
        return [...unique, ...current].slice(0, 500);
      });
      setError("");
      return true;
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Could not import inventory JSON.");
      return false;
    }
  }, []);

  const matches = useMemo<InventoryMatch[]>(() => findInventoryMatches(assets, records), [assets, records]);

  return { assets, matches, error, setError, addAsset, removeAsset, updateAsset, importAssets };
}
