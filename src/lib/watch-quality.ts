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
