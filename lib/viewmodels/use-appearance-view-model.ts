"use client";

import { useEffect, useState } from "react";
import { defaultAppearance, type Appearance, type BackgroundId } from "@/lib/models/appearance";
import type { WorkspacePage } from "@/lib/models/workspace";
import { prepareCustomBackground, readAppearance, saveAppearance } from "@/lib/services/appearance-service";

export function useAppearanceViewModel() {
  const [appearance, setAppearance] = useState<Appearance>(defaultAppearance);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    try { setAppearance(readAppearance()); }
    catch { setError("Saved appearance could not be read. You can still choose a background."); }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { saveAppearance(appearance); }
    catch { setError("This preference could not be saved. It will work until you leave this page."); }
  }, [appearance, loaded]);
  function updateAppearance(changes: Partial<Appearance>) {
    setError("");
    setAppearance((current) => ({ ...current, ...changes }));
  }
  function chooseBackground(page: WorkspacePage, background: BackgroundId) {
    setError("");
    setAppearance((current) => ({ ...current, slideBackgrounds: { ...current.slideBackgrounds, [page]: background } }));
  }
  async function uploadImage(file: File, page: WorkspacePage) {
    setBusy(true);
    setError("");
    try {
      const customImage = await prepareCustomBackground(file);
      setAppearance((current) => ({ ...current, slideBackgrounds: { ...current.slideBackgrounds, [page]: "custom" }, customImage }));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "This image could not be opened.");
    } finally { setBusy(false); }
  }
  return { appearance, busy, error, updateAppearance, chooseBackground, uploadImage, reset: () => { setError(""); setAppearance(defaultAppearance); } };
}
