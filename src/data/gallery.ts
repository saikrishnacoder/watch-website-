import type { WatchDesign } from "../config/types";

/**
 * The six views a reference page shows, and the dial copy derived from a design.
 *
 * `drawing` views are rendered live from the watch's own design data, so the
 * dial is always the reference the client is looking at. The photography is the
 * maison's art-directed placeholder set in `public/generated/`; each reference
 * gets its own shots dropped in here when the atelier delivers them.
 */
export type GalleryView = {
  key: string;
  label: string;
  caption: string;
  kind: "drawing" | "photograph";
  src?: string;
  alt?: string;
};

const MAISON_PHOTOGRAPHS = {
  case: "/generated/case-profile.jpg",
  calibre: "/generated/extreme-calibre.jpg",
  strap: "/generated/strap-detail.jpg",
  wrist: "/generated/low-wrist.jpg",
  bench: "/generated/atelier-bench.jpg",
} as const;

export function galleryFor(name: string, reference: string): GalleryView[] {
  return [
    {
      key: "dial",
      label: "Dial",
      caption: "The dial as drawn in the atelier, from the reference sheet.",
      kind: "drawing",
    },
    {
      key: "case",
      label: "Case",
      caption: "Profile of the case, crown and hand-finished bevels.",
      kind: "photograph",
      src: MAISON_PHOTOGRAPHS.case,
      alt: `Case profile of ${name}, reference ${reference}`,
    },
    {
      key: "calibre",
      label: "Calibre",
      caption: "The movement through the sapphire caseback.",
      kind: "photograph",
      src: MAISON_PHOTOGRAPHS.calibre,
      alt: `Calibre of ${name} seen through the caseback`,
    },
    {
      key: "strap",
      label: "Strap",
      caption: "Glazed alligator and the buckle, cut to the case.",
      kind: "photograph",
      src: MAISON_PHOTOGRAPHS.strap,
      alt: `Strap and buckle of ${name}`,
    },
    {
      key: "wrist",
      label: "On the wrist",
      caption: "Worn on a 170 mm wrist, under a cuff.",
      kind: "photograph",
      src: MAISON_PHOTOGRAPHS.wrist,
      alt: `${name} worn on the wrist`,
    },
    {
      key: "atelier",
      label: "Atelier",
      caption: "Geneva, at the bench where the case is finished.",
      kind: "photograph",
      src: MAISON_PHOTOGRAPHS.bench,
      alt: "The watchmaking bench in the Geneva atelier",
    },
  ];
}

const MARKERS: Record<WatchDesign["markers"], string> = {
  baton: "applied baton indexes",
  roman: "printed Roman numerals",
  arabic: "applied Arabic numerals",
  dots: "applied dot indexes",
};

function hexToHsl(hex: string) {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((char) => char + char)
          .join("")
      : value;
  const [r, g, b] = [0, 2, 4].map((offset) => parseInt(full.slice(offset, offset + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h: (h + 360) % 360, s, l };
}

function dialTone(hex: string) {
  const { h, s, l } = hexToHsl(hex);
  if (l > 0.82) return "Ivory";
  if (l < 0.15) return "Black";
  if (l < 0.3) return s < 0.12 ? "Graphite" : "Midnight";
  if (h >= 15 && h <= 70) return l > 0.55 ? (s < 0.2 ? "Silver-grained" : "Champagne") : "Bronze";
  if (h > 170 && h < 265) return "Deep blue";
  if (s < 0.12) return "Silver-grained";
  return "Smoked";
}

export function describeDial(design: WatchDesign) {
  return `${dialTone(design.dial)} dial, ${MARKERS[design.markers]}`;
}
