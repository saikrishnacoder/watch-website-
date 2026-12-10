/**
 * The configurator's single source of truth: the five steps, every option with
 * its price and lead time, the price and delivery maths, and the URL code that
 * makes a composition shareable.
 *
 * Both the guided UI and the 3D stage read from here, so an option can never
 * be priced one way and drawn another.
 */
import type { CaseMetal, MarkerStyle, StrapStyle, WatchDesign } from "../config/types";
import { site } from "../config/site";

export type ConfiguratorStepId = "case" | "dial" | "markers" | "strap" | "engraving";

export type ConfiguratorState = {
  case: CaseMetal;
  dial: DialId;
  markers: MarkerStyle;
  strap: StrapId;
  engraving: string;
};

export type DialId = "ivory" | "midnight" | "forest" | "burgundy" | "champagne";
export type StrapId = "alligator-noir" | "alligator-bordeaux" | "bracelet-steel" | "textile-graphite";

export type OptionOf<Id extends string = string> = {
  id: Id;
  label: string;
  /** Added to the base price, in CHF. */
  price: number;
  /** Added to the base lead time, in weeks. */
  weeks: number;
  note: string;
  swatch: string;
  /** The finish drawn on the 3D model, when it differs from the label. */
  material?: string;
};

export const BASE_PRICE = 14800;
export const BASE_WEEKS = 6;
export const ENGRAVING_PRICE = 420;
export const ENGRAVING_WEEKS = 1;
export const ENGRAVING_LIMIT = 24;
export const CONFIRMATION = "Atelier confirmation within two days";

export const caseOptions: OptionOf<CaseMetal>[] = [
  { id: "steel", label: "Steel", price: 0, weeks: 0, note: "Brushed 316L, polished bevels", swatch: "#c9ced5" },
  { id: "gold", label: "Yellow gold", price: 8200, weeks: 2, note: "18k, hand-polished caseband", swatch: "#d8b26c" },
  { id: "rose", label: "Rose gold", price: 7900, weeks: 2, note: "18k 5N, warm under the light", swatch: "#d9a189" },
  { id: "black", label: "Black DLC", price: 3100, weeks: 1, note: "Diamond-like carbon over steel", swatch: "#2c2c33" },
];

export const dialOptions: (OptionOf<DialId> & { hex: string; text: string })[] = [
  { id: "ivory", label: "Ivory", price: 0, weeks: 0, note: "Grained, warm in the hand", swatch: "#f3ead8", hex: "#f3ead8", text: "#241d16" },
  { id: "midnight", label: "Midnight", price: 250, weeks: 0, note: "Bleu de nuit, sunray brushed", swatch: "#1a1d24", hex: "#1a1d24", text: "#e8e2d6" },
  { id: "forest", label: "Forest", price: 300, weeks: 0, note: "Deep green, fine soleil", swatch: "#1e3a34", hex: "#1e3a34", text: "#ece6da" },
  { id: "burgundy", label: "Burgundy", price: 300, weeks: 0, note: "Lacquered claret, seven coats", swatch: "#6b1d2a", hex: "#6b1d2a", text: "#f0e6d8" },
  { id: "champagne", label: "Champagne", price: 450, weeks: 0, note: "Gold opaline, hand-applied", swatch: "#c5a46a", hex: "#c5a46a", text: "#201a12" },
];

export const markerOptions: OptionOf<MarkerStyle>[] = [
  { id: "baton", label: "Baton", price: 0, weeks: 0, note: "Applied gold, faceted", swatch: "#c9a86c" },
  { id: "roman", label: "Roman", price: 0, weeks: 0, note: "Printed in the register", swatch: "#b8ac97" },
  { id: "arabic", label: "Arabic", price: 650, weeks: 0, note: "Gold appliques, punched", swatch: "#e0c188" },
  { id: "dots", label: "Dots", price: 300, weeks: 0, note: "Eight round plots, luminous", swatch: "#efe6cf" },
];

export const strapOptions: (OptionOf<StrapId> & { style: StrapStyle; color: string })[] = [
  { id: "alligator-noir", label: "Alligator, noir", price: 0, weeks: 0, note: "Square-scale, hand-stitched", swatch: "#2a1f18", style: "leather", color: "#2a1f18", material: "Alligator" },
  { id: "alligator-bordeaux", label: "Alligator, bordeaux", price: 250, weeks: 0, note: "Tanned in the Jura", swatch: "#5b1f24", style: "leather", color: "#5b1f24", material: "Alligator" },
  { id: "bracelet-steel", label: "Steel bracelet", price: 1450, weeks: 1, note: "Five-link, integrated endpieces", swatch: "#c5c7ca", style: "bracelet", color: "#c5c7ca", material: "Steel" },
  { id: "textile-graphite", label: "Textile, graphite", price: 150, weeks: 0, note: "Woven in the Vallée de Joux", swatch: "#1c2430", style: "nato", color: "#1c2430", material: "Textile" },
];

export const STEPS: {
  id: ConfiguratorStepId;
  index: number;
  label: string;
  title: string;
  lede: string;
  /** What the camera turns to. */
  focus: ConfiguratorStepId;
  /** The camera move, shown on the stage so the visitor sees the bench turn to them. */
  shot: string;
}[] = [
  {
    id: "case",
    index: 1,
    label: "Case",
    title: "Step one — the case",
    lede: "Eight metres from the kiln, every caseband is turned on a lathe and bevelled by hand. Choose the metal.",
    focus: "case",
    shot: "Case flank, three-quarter",
  },
  {
    id: "dial",
    index: 2,
    label: "Dial",
    title: "Step two — the dial",
    lede: "Five registers, each lacquered or brushed in the atelier. The gold meridian at twelve stays on every one.",
    focus: "dial",
    shot: "Dial, straight down",
  },
  {
    id: "markers",
    index: 3,
    label: "Markers",
    title: "Step three — the markers",
    lede: "Applied or printed, faceted or round. Each application is set by hand under a loupe.",
    focus: "markers",
    shot: "Macro on the indices",
  },
  {
    id: "strap",
    index: 4,
    label: "Strap",
    title: "Step four — the strap",
    lede: "Alligator stitched with a single needle, or an integrated bracelet finished to the same standard as the case.",
    focus: "strap",
    shot: "Pulled back, strap silhouette",
  },
  {
    id: "engraving",
    index: 5,
    label: "Engraving",
    title: "Step five — the engraving",
    lede: "Up to twenty-four characters, engraved between the lugs and filled with rhodium. Turn the watch over to read it.",
    focus: "engraving",
    shot: "Turned over, caseback macro",
  },
];

export const DEFAULT_CONFIG: ConfiguratorState = {
  case: "rose",
  dial: "midnight",
  markers: "baton",
  strap: "alligator-noir",
  engraving: "",
};

export function caseOption(id: CaseMetal) {
  return caseOptions.find((option) => option.id === id) ?? caseOptions[0];
}

export function dialOption(id: DialId) {
  return dialOptions.find((option) => option.id === id) ?? dialOptions[0];
}

export function markerOption(id: MarkerStyle) {
  return markerOptions.find((option) => option.id === id) ?? markerOptions[0];
}

export function strapOption(id: StrapId) {
  return strapOptions.find((option) => option.id === id) ?? strapOptions[0];
}

export function normaliseEngraving(value: string) {
  return value.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, ENGRAVING_LIMIT).trimEnd();
}

export function configPrice(state: ConfiguratorState) {
  return (
    BASE_PRICE +
    caseOption(state.case).price +
    dialOption(state.dial).price +
    markerOption(state.markers).price +
    strapOption(state.strap).price +
    (state.engraving.trim() ? ENGRAVING_PRICE : 0)
  );
}

export function configWeeks(state: ConfiguratorState) {
  return (
    BASE_WEEKS +
    caseOption(state.case).weeks +
    dialOption(state.dial).weeks +
    markerOption(state.markers).weeks +
    strapOption(state.strap).weeks +
    (state.engraving.trim() ? ENGRAVING_WEEKS : 0)
  );
}

export function priceBreakdown(state: ConfiguratorState) {
  const rows = [
    { label: "Horizon 34, base", amount: BASE_PRICE },
    { label: `Case · ${caseOption(state.case).label}`, amount: caseOption(state.case).price },
    { label: `Dial · ${dialOption(state.dial).label}`, amount: dialOption(state.dial).price },
    { label: `Markers · ${markerOption(state.markers).label}`, amount: markerOption(state.markers).price },
    { label: `Strap · ${strapOption(state.strap).label}`, amount: strapOption(state.strap).price },
    { label: "Caseback engraving", amount: state.engraving.trim() ? ENGRAVING_PRICE : 0 },
  ];
  return { rows, total: configPrice(state) };
}

const formatter = new Intl.NumberFormat(site.locale, {
  style: "currency",
  currency: site.currency,
  maximumFractionDigits: 0,
});

export function formatMoney(amount: number) {
  return formatter.format(amount);
}

export function leadLabel(weeks: number) {
  return weeks === 1 ? "1 week" : `${weeks} weeks`;
}

/**
 * The bench spins continuously only when the machine can afford it. On a
 * software rasteriser (SwiftShader, llvmpipe) or with reduced motion asked for,
 * it settles on a still frame: an unbounded loop there starves every other
 * control on the page.
 */
export function benchStaysStill(input: { reduceMotion: boolean; softwareGL: boolean }) {
  return input.reduceMotion || input.softwareGL;
}

/** The design handed to the 3D model and to the product page. */
export function toDesign(state: ConfiguratorState): WatchDesign {
  const dial = dialOption(state.dial);
  const strap = strapOption(state.strap);
  return {
    caseMetal: state.case,
    dial: dial.hex,
    dialText: dial.text,
    markers: state.markers,
    hands: "dauphine",
    bezel:
      state.case === "black" ? "ceramic" : state.case === "steel" && state.strap === "bracelet-steel" ? "tachymeter" : "fluted",
    strap: strap.style,
    strapColor: strap.color,
  };
}

/* --------------------------------------------------------------- url code */

const ORDER = ["case", "dial", "markers", "strap"] as const;

function base64Url(text: string) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(code: string) {
  const padded = code.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "="));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * `rose.midnight.baton.alligator-noir` plus a fourth-plus segment holding the
 * engraving, base64url-encoded so any character survives a link.
 */
export function encodeConfig(state: ConfiguratorState) {
  const parts = [state.case, state.dial, state.markers, state.strap];
  const engraving = state.engraving.trim();
  return engraving ? [...parts, base64Url(engraving)].join(".") : parts.join(".");
}

export function decodeConfig(code: string | null | undefined): ConfiguratorState {
  const tokens = (code ?? "").split(".");
  const state: ConfiguratorState = { ...DEFAULT_CONFIG };
  if (tokens.length >= 4) {
    ORDER.forEach((key, index) => {
      const token = tokens[index];
      if (!token) return;
      if (key === "case" && caseOptions.some((option) => option.id === token)) state.case = token as CaseMetal;
      if (key === "dial" && dialOptions.some((option) => option.id === token)) state.dial = token as DialId;
      if (key === "markers" && markerOptions.some((option) => option.id === token)) state.markers = token as MarkerStyle;
      if (key === "strap" && strapOptions.some((option) => option.id === token)) state.strap = token as StrapId;
    });
  }
  if (tokens.length >= 5) {
    try {
      state.engraving = normaliseEngraving(fromBase64Url(tokens.slice(4).join(".")));
    } catch {
      state.engraving = "";
    }
  }
  return state;
}

/**
 * A composition read from either the compact `c=` code the share button writes,
 * or the spelled-out parameters a client or a boutique may type by hand:
 * `/compose?case=gold&dial=midnight&strap=alligator-noir`.
 */
export function readConfig(search: string) {
  const params = new URLSearchParams(search);
  const code = params.get("c");
  if (code) return decodeConfig(code);

  const named = ["case", "dial", "markers", "strap"].map((key) => params.get(key) ?? "");
  if (!named.some(Boolean)) return decodeConfig(null);
  const engraving = params.get("engraving");
  const encoded = engraving ? `${named.join(".")}.${base64Url(engraving)}` : named.join(".");
  return decodeConfig(encoded);
}

/** The note that travels with a composition request, so the atelier reads the price. */
export function requestNote(state: ConfiguratorState) {
  const engraved = state.engraving.trim();
  return [
    `Composition — ${compositionLine(state)}${engraved ? `, caseback engraved “${engraved}”` : ""}.`,
    `${formatMoney(configPrice(state))}, ${CONFIRMATION.toLowerCase()}, ready in about ${leadLabel(configWeeks(state))}.`,
    `Code ${encodeConfig(state)}.`,
  ].join(" ");
}

/** The request CTA: the boutique form opens with the composition and its price already written. */
export function requestPath(state: ConfiguratorState, watchSlug: string) {
  return `/boutique?watch=${encodeURIComponent(watchSlug)}&message=${encodeURIComponent(requestNote(state))}`;
}

/**
 * The share link spells the composition out — `?case=gold&dial=encre&strap=leather`
 * — so the client who forwards it, and the boutique that opens it, can read and
 * even edit it in the address bar. The compact `c=` code stays readable for
 * links already sent.
 */
export function namedParams(state: ConfiguratorState) {
  const params = new URLSearchParams();
  params.set("case", state.case);
  params.set("dial", state.dial);
  params.set("markers", state.markers);
  params.set("strap", state.strap);
  const engraving = state.engraving.trim();
  if (engraving) params.set("engraving", engraving);
  return params.toString();
}

export function sharePath(state: ConfiguratorState) {
  return `/compose?${namedParams(state)}`;
}

export function shareUrl(state: ConfiguratorState, origin: string) {
  return `${origin.replace(/\/+$/, "")}/compose?${namedParams(state)}`;
}

/** One line naming the composition, for the share image and the summary. */
export function compositionLine(state: ConfiguratorState) {
  return [
    caseOption(state.case).label,
    `${dialOption(state.dial).label} dial`,
    `${markerOption(state.markers).label} markers`,
    strapOption(state.strap).label,
  ].join(" · ");
}
