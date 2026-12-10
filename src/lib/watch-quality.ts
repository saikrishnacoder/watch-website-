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
/**
 * What the page actually serves a device, including devices that are served no
 * live scene at all.
 *
 * `poster` means: no renderer, no geometry, no animation frames — a lit still
 * plus an explicit "Enable 3D" opt-in. A software rasteriser (SwiftShader,
 * llvmpipe) belongs here: it can draw the scene, but at a cost that lands as a
 * multi-second main-thread block, which is exactly what the budget forbids.
 */
export type DeviceTier = "high" | "mid" | "low" | "poster";

export function deviceTier(view: {
  width: number;
  memory?: number;
  cores: number;
  webgl: boolean;
  softwareGL: boolean;
  saveData: boolean;
  lowPower: boolean;
}): DeviceTier {
  if (!view.webgl || view.softwareGL || view.saveData || view.lowPower) return "poster";
  const quality = qualityTier(view);
  return quality === "medium" ? "mid" : quality;
}

/** The three.js quality band a device tier is drawn at. */
export function tierQuality(tier: DeviceTier): WatchQuality {
  return tier === "high" ? "high" : tier === "mid" ? "medium" : "low";
}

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

/**
 * The pixel ratio a stage may draw at, given its tier, the device's current
 * ratio and whether the stage has already dropped resolution for frame rate.
 *
 * Kept pure and applied on every resize: `devicePixelRatio` changes when a
 * window moves to another display or the page zooms, so a value read once at
 * mount silently drifts past the budget on the second-largest monitors.
 */
export function cappedPixelRatio(quality: WatchQuality, deviceRatio: number): number {
  return Math.min(deviceRatio || 1, QUALITY[quality].dpr);
}
