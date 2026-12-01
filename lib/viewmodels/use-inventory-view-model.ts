"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CveRecord } from "@/lib/models/cve";
import { findInventoryMatches, type InventoryAsset, type InventoryMatch } from "@/lib/models/inventory";
import { mergeInventoryAssets, parseInventoryImport, readInventory, saveInventory } from "@/lib/services/inventory-service";
import { canEditWorkspace, REMOTE_CHANGE } from "@/lib/services/workspace-sync-service";

export function useInventoryViewModel(records: CveRecord[]) {
  const [assets, setAssets] = useState<InventoryAsset[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    setAssets(readInventory());
    const reload = () => setAssets(readInventory());
    window.addEventListener(REMOTE_CHANGE, reload);
    return () => window.removeEventListener(REMOTE_CHANGE, reload);
  }, []);

  const commit = useCallback((next: InventoryAsset[]) => {
    if (!canEditWorkspace()) { setError("This workspace is read-only."); return false; }
    try {
      saveInventory(next); setAssets(next); setError(""); return true;
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save inventory in this browser.");
      return false;
    }
  }, []);

  const addAsset = useCallback((asset: Omit<InventoryAsset, "id" | "addedAt">) => {
    if (assets.length >= 500) { setError("Inventory is full (500 assets). Remove an asset before adding another."); return false; }
    try { return commit([...parseInventoryImport([asset]), ...assets]); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not add this asset."); return false; }
  }, [assets, commit]);

  const removeAsset = useCallback((id: string) => {
    return commit(assets.filter((asset) => asset.id !== id));
  }, [assets, commit]);

  const updateAsset = useCallback((
    id: string,
    changes: Partial<Omit<InventoryAsset, "id" | "addedAt">>,
  ) => {
    try { return commit(parseInventoryImport(assets.map((asset) => asset.id === id ? { ...asset, ...changes } : asset))); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Could not update this asset."); return false; }
  }, [assets, commit]);

  const importAssets = useCallback((json: string) => {
    if (!canEditWorkspace()) { setError("This workspace is read-only."); return false; }
    try {
      const imported = parseInventoryImport(JSON.parse(json));
      return commit(mergeInventoryAssets(assets, imported));
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : "Could not import inventory JSON.");
      return false;
    }
  }, [assets, commit]);

  const matches = useMemo<InventoryMatch[]>(() => findInventoryMatches(assets, records), [assets, records]);

  return { assets, matches, error, setError, addAsset, removeAsset, updateAsset, importAssets };
}
