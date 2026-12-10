/**
 * One motion vocabulary for the maison. Every reveal, wipe, press and canvas
 * hand-off takes its curve and travel from here, so nothing on the site moves
 * on a curve of its own. The CSS mirror of these values lives in `:root` as
 * `--ease-expo`, `--ease-soft` and `--ease-wipe`.
 */

/** GSAP's expo.out: the curve the brand decelerates on. */
export const EASE_EXPO = "cubic-bezier(0.16, 1, 0.3, 1)";

/** Softer out, for hairlines and hover states that must not snap. */
export const EASE_SOFT = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Symmetric: a curtain must leave as fast as it arrives. */
export const EASE_WIPE = "cubic-bezier(0.65, 0, 0.35, 1)";

/** The blur a reveal sharpens out of, in px. */
export const REVEAL_BLUR = 4;

/**
 * One half of a page transition, in ms: the curtain closing, the page leaving
 * under it, and the curtain retracting. Kept equal so the outgoing page is
 * still painted when the gold has closed over it.
 */
export const WIPE_MS = 340;

/** The named durations, in ms. The CSS mirrors these as `--dur-*`. */
export const DURATION = {
  quick: 160,
  press: 220,
  cursor: 250,
  hover: 320,
  wipe: 340,
  copy: 460,
  reveal: 620,
  handoff: 640,
} as const;

/** The same durations in seconds, for framer-motion's `transition.duration`. */
export const SECONDS = (ms: number) => ms / 1000;

/** The curves as framer-motion's cubic-bezier tuple. */
export const EASE_EXPO_TUPLE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const EASE_SOFT_TUPLE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const EASE_WIPE_TUPLE: [number, number, number, number] = [0.65, 0, 0.35, 1];

/** The furthest a primary CTA may travel toward the pointer, in px. */
export const MAGNET_MAX = 6;

const MAGNET_PULL = 0.18;

/**
 * Magnetic hover travel: the offset of the pointer from the control's centre,
 * pulled toward it by a fixed fraction and then held inside +/- MAGNET_MAX.
 * Small enough to read as attraction rather than as a moving target.
 */
export function magnetOffset(dx: number, dy: number, max = MAGNET_MAX) {
  const clamp = (value: number) => Math.max(-max, Math.min(max, value * MAGNET_PULL));
  return { x: clamp(dx), y: clamp(dy) };
}
