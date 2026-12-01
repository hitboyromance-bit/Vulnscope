import { backgrounds, defaultAppearance, type Appearance } from "@/lib/models/appearance";
import { pages } from "@/lib/models/workspace";

const STORAGE_KEY = "vulnscope.appearance.v1";
const MAX_DATA_LENGTH = 2_000_000;

export function readAppearance(): Appearance {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return defaultAppearance;
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object") return defaultAppearance;
  const customImage = typeof parsed.customImage === "string" && parsed.customImage.length <= MAX_DATA_LENGTH
    && /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(parsed.customImage) ? parsed.customImage : undefined;
  const slideBackgrounds: Appearance["slideBackgrounds"] = {};
  // Keep existing photography while adopting the publication's neutral palette.
  const keepChoice = (background: unknown) => parsed.theme === "editorial" || background === "custom" || (typeof background === "string" && background.startsWith("photo-"));
  if (parsed.slideBackgrounds && typeof parsed.slideBackgrounds === "object") {
    for (const page of pages) {
      const background = parsed.slideBackgrounds[page.id];
      if (keepChoice(background) && (backgrounds.some((item) => item.id === background) || (background === "custom" && customImage))) slideBackgrounds[page.id] = background;
    }
  }
  // Preserve a compatible previous global choice on the briefing only.
  else if (keepChoice(parsed.background) && (backgrounds.some((item) => item.id === parsed.background) || (parsed.background === "custom" && customImage))) {
    slideBackgrounds.dashboard = parsed.background;
  }
  return {
    theme: "editorial",
    slideBackgrounds,
    photoBackdrop: parsed.photoBackdrop === true,
    dimming: typeof parsed.dimming === "number" && Number.isFinite(parsed.dimming) ? Math.max(30, Math.min(85, parsed.dimming)) : defaultAppearance.dimming,
    position: ["left", "right", "center"].includes(parsed.position) ? parsed.position : "center",
    customImage,
  };
}

export function saveAppearance(appearance: Appearance) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
}

export async function prepareCustomBackground(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Choose a JPG, PNG, or WebP image.");
  if (file.size > 5 * 1024 * 1024) throw new Error("Choose an image smaller than 5 MB.");
  const bitmap = await createImageBitmap(file, { resizeWidth: 1600 });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not prepare this image.");
    context.drawImage(bitmap, 0, 0);
    const image = canvas.toDataURL("image/webp", 0.8);
    if (image.length > MAX_DATA_LENGTH) throw new Error("This image is too detailed to save. Try a smaller picture.");
    return image;
  } finally { bitmap.close(); }
}
