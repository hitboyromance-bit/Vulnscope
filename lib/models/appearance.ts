import type { WorkspacePage } from "@/lib/models/workspace";

export const backgrounds = [
  { id: "photo-network", label: "Network cables", image: "url('/photos/network.webp')" },
  { id: "photo-hardware", label: "Circuit board", image: "url('/photos/hardware.webp')" },
  { id: "photo-server", label: "Server room", image: "url('/photos/server.webp')" },
  { id: "photo-earth", label: "Earth", image: "url('/photos/earth.webp')" },
  { id: "photo-research", label: "Research workspace", image: "url('/photos/research.webp')" },
  { id: "photo-architecture", label: "Glass architecture", image: "url('/photos/architecture.webp')" },
  { id: "editorial-paper", label: "Paper", image: "linear-gradient(#f5f3ed, #f5f3ed)" },
  { id: "editorial-sage", label: "Sage", image: "linear-gradient(#dfe6d8, #dfe6d8)" },
  { id: "editorial-clay", label: "Clay", image: "linear-gradient(#eaded6, #eaded6)" },
  { id: "editorial-slate", label: "Slate", image: "linear-gradient(#dce3e4, #dce3e4)" },
  { id: "editorial-sand", label: "Sand", image: "linear-gradient(#e9e3d2, #e9e3d2)" },
  { id: "editorial-white", label: "White", image: "linear-gradient(#fffdf8, #fffdf8)" },
] as const;
export type BackgroundId = typeof backgrounds[number]["id"] | "custom";
export const backgroundSizes: Partial<Record<BackgroundId, string>> = {};
export const defaultSlideBackgrounds: Record<WorkspacePage, BackgroundId> = {
  workspace: "photo-architecture",
  dashboard: "photo-network", inventory: "photo-hardware", search: "photo-server", analytics: "photo-earth", assistant: "photo-research", settings: "photo-architecture",
};
export type Appearance = { theme: "editorial"; slideBackgrounds: Partial<Record<WorkspacePage, BackgroundId>>; photoBackdrop: boolean; dimming: number; position: "center" | "left" | "right"; customImage?: string };
export const defaultAppearance: Appearance = { theme: "editorial", slideBackgrounds: {}, photoBackdrop: false, dimming: 75, position: "center" };

