"use client";

import { backgrounds, backgroundSizes, defaultSlideBackgrounds } from "@/lib/models/appearance";
import { pages, type WorkspacePage } from "@/lib/models/workspace";
import type { useAppearanceViewModel } from "@/lib/viewmodels/use-appearance-view-model";

export default function PageBackgroundSettings({ page, controls }: { page: WorkspacePage; controls: ReturnType<typeof useAppearanceViewModel> }) {
  const { appearance, busy, error, chooseBackground, updateAppearance, uploadImage, reset } = controls;
  const backgroundId = appearance.slideBackgrounds[page] ?? defaultSlideBackgrounds[page];
  return <details className="page-background-options">
    <summary>Background</summary>
    <div className="page-background-panel">
      <h2>Background for {pages.find((item) => item.id === page)?.label}</h2>
      <div className="background-options" role="group" aria-label="Choose a page background">
        {backgrounds.map((item) => <button type="button" key={item.id} aria-pressed={backgroundId === item.id} disabled={busy} onClick={() => chooseBackground(page, item.id)}><span className="background-swatch" style={{ backgroundImage: item.image, backgroundSize: backgroundSizes[item.id] ?? "cover" }} /><span>{item.label}</span></button>)}
        {appearance.customImage && <button type="button" aria-pressed={backgroundId === "custom"} disabled={busy} onClick={() => chooseBackground(page, "custom")}><span className="background-swatch" style={{ backgroundImage: `url("${appearance.customImage}")` }} /><span>Your image</span></button>}
      </div>
      <div className="appearance-adjustments">
        <label className="backdrop-switch"><input type="checkbox" checked={appearance.photoBackdrop} onChange={(event) => updateAppearance({ photoBackdrop: event.target.checked })} />Show the section photo behind the page</label>
        <label>Background fade <span>{appearance.dimming}%</span><input aria-label="Background fade" type="range" min="30" max="85" value={appearance.dimming} onChange={(event) => updateAppearance({ dimming: Number(event.target.value) })} /></label>
        <label>Image position<select aria-label="Image position" value={appearance.position} onChange={(event) => updateAppearance({ position: event.target.value as "center" | "left" | "right" })}><option value="center">Center</option><option value="left">Left</option><option value="right">Right</option></select></label>
        <label className="background-upload">{busy ? "Preparing image…" : "Use your own image"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void uploadImage(file, page); }} /></label>
        <button type="button" className="appearance-reset" disabled={busy} onClick={reset}>Reset all backgrounds</button>
      </div>
      <p className="appearance-note">Photos appear in this section’s artwork. The optional page backdrop, fade, and position apply across sections. Preferences and custom images stay in this browser. JPG, PNG, or WebP, up to 5 MB.</p>
      {error && <p className="appearance-error" role="alert">{error}</p>}
    </div>
  </details>;
}
