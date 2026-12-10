import type { PathKind } from "./journey";

/**
 * The one number the whole scroll story shares.
 *
 * It lives apart from `scroll-story.ts` on purpose: the page renders act copy
 * from it on first paint, while GSAP and Lenis — which only ever *write* to it —
 * stay in a chunk that loads when the story comes into view.
 */
export const story = {
  /** Scrubbed progress through the four acts, 0 → 1. */
  value: 0,
  /** Raw scroll progress, before the scrub smoothing. */
  raw: 0,
  /** Index into ACTS. */
  act: 0,
  /** Which camera path the current viewport uses. */
  path: "wide" as PathKind,
  /** True while a scrubbed story is running (false under reduced motion). */
  scrubbing: false,
  /** The scroll range the four acts occupy, in document pixels. */
  range: { start: 0, end: 0 },
};
