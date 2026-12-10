/**
 * Adaptive quality, shared by every stage that draws the watch.
 *
 * One rule, the one the frame budget asks for: if a stage cannot hold its frame
 * rate, drop the pixel ratio to 1 and keep it there. Resolution is the cheapest
 * thing to give up — a slightly softer frame reads as film grain, where a
 * stuttering one reads as cheap.
 *
 * Kept free of three.js and of timers so a test can drive it with synthetic
 * frame times: `sample(now, renderMs)` on every frame, a decision once per
 * window.
 */

export type FrameGovernorOptions = {
  /** Below this the stage gives up resolution. */
  targetFps?: number;
  /** Length of the measurement window. Long enough to skip a slow start. */
  windowMs?: number;
  /** A frame that took longer than this counts as slow. */
  slowFrameMs?: number;
  /** A window needs this many slow frames before it is believed. */
  minSlowFrames?: number;
};

export type FrameWindow = {
  fps: number;
  slowFrames: number;
  /** True on the window that crosses the threshold — never on a later one. */
  degrade: boolean;
};

const DEFAULTS: Required<FrameGovernorOptions> = {
  targetFps: 40,
  windowMs: 1000,
  slowFrameMs: 26,
  minSlowFrames: 18,
};

export type FrameGovernor = {
  /** Call once per drawn frame. Returns a decision, or null inside a window. */
  sample(nowMs: number, renderMs: number): FrameWindow | null;
  /** True once the stage has dropped resolution. It never flips back. */
  readonly degraded: boolean;
  /** Start a fresh window (after a resize, a resume, or a new scene). */
  reset(nowMs?: number): void;
};

export function createFrameGovernor(options: FrameGovernorOptions = {}): FrameGovernor {
  const config = { ...DEFAULTS, ...options };
  let windowStart: number | null = null;
  let frames = 0;
  let slowFrames = 0;
  let degraded = false;

  return {
    get degraded() {
      return degraded;
    },
    reset(nowMs = 0) {
      windowStart = nowMs;
      frames = 0;
      slowFrames = 0;
    },
    sample(nowMs, renderMs) {
      if (windowStart === null) windowStart = nowMs;
      frames += 1;
      if (renderMs > config.slowFrameMs) slowFrames += 1;

      const span = nowMs - windowStart;
      if (span < config.windowMs) return null;

      const fps = Math.round((frames * 1000) / Math.max(1, span));
      const slow = slowFrames;
      const below = fps < config.targetFps && slow >= config.minSlowFrames;
      const degrade = below && !degraded;
      if (degrade) degraded = true;

      windowStart = nowMs;
      frames = 0;
      slowFrames = 0;

      return { fps, slowFrames: slow, degrade };
    },
  };
}

/** The pixel ratio a stage should draw at, given the device's own ratio. */
export function governedPixelRatio(base: number, degraded: boolean): number {
  return degraded ? Math.min(1, base) : base;
}
