/**
 * Quality vocabulary, kept free of three.js so the hero can pick a tier
 * without pulling the renderer into the initial bundle.
 */

export type WatchQuality = "high" | "medium" | "low";

export const QUALITY: Record<
  WatchQuality,
  { segments: number; dial: number; strap: number; dpr: number; shadow: number }
> = {
  high: { segments: 128, dial: 1024, strap: 28, dpr: 2, shadow: 512 },
  medium: { segments: 96, dial: 768, strap: 20, dpr: 1.75, shadow: 256 },
  low: { segments: 56, dial: 512, strap: 12, dpr: 1.35, shadow: 0 },
};

export function qualityFor(narrow: boolean, memory: number | undefined): WatchQuality {
  if (narrow) return memory !== undefined && memory <= 4 ? "low" : "medium";
  if (memory !== undefined && memory <= 4) return "medium";
  return "high";
}

/**
 * The level of detail a device is served, from the three things that actually
 * predict whether it can draw the scene: viewport class, memory and cores.
 *
 * Phones get the low-poly model, tablets the mid-poly one, desktops the full
 * lathe. A phone with two gigabytes is not served the low tier at all — it
 * gets the static fallback instead (see `DeviceCapabilities.lowPower`).
 */
export function qualityTier(view: {
  width: number;
  memory?: number;
  cores: number;
}): WatchQuality {
  const scarce = (view.memory !== undefined && view.memory <= 4) || view.cores <= 4;
  if (view.width < 768) return scarce ? "low" : "medium";
  if (view.width < 1200 || view.cores <= 6) return "medium";
  if (view.memory !== undefined && view.memory <= 4) return "medium";
  return "high";
}
