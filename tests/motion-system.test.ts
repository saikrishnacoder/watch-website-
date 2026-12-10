import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  EASE_EXPO,
  EASE_SOFT,
  EASE_WIPE,
  MAGNET_MAX,
  WIPE_MS,
  REVEAL_BLUR,
  magnetOffset,
} from "../src/lib/motion";

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
const rule = (selector: string) => {
  const start = css.indexOf(selector);
  expect(start, `${selector} missing from index.css`).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
};

describe("one easing vocabulary", () => {
  it("publishes the same curves in CSS as in TypeScript", () => {
    expect(css).toContain(`--ease-expo: ${EASE_EXPO};`);
    expect(css).toContain(`--ease-soft: ${EASE_SOFT};`);
    expect(css).toContain(`--ease-wipe: ${EASE_WIPE};`);
  });

  it("declares a cubic-bezier once, in the token block, and nowhere else", () => {
    const uses = css.match(/cubic-bezier\(/g) ?? [];
    expect(uses).toHaveLength(3);
  });

  it("keeps every motion rule on a token rather than its own curve", () => {
    expect(rule(".route-wipe.is-in .route-wipe-panel")).toContain("var(--ease-wipe)");
    expect(rule(".route-wipe.is-out .route-wipe-panel")).toContain("var(--ease-wipe)");
    expect(rule(".route-wipe .route-wipe-line")).toContain("var(--gold)");
    expect(rule(".btn")).toContain("var(--ease-expo)");
    expect(rule(".btn::after")).toContain("var(--ease-soft)");
  });

  it("gives the wipe a leading edge, so it reads as the meridian and not a bar", () => {
    expect(css).toContain(".route-wipe .route-wipe-line::after");
  });
});

describe("text reveals", () => {
  it("rises out of a mask on expo.out and sharpens from exactly 4px of blur", () => {
    const mask = rule(".reveal-mask .reveal-inner");
    expect(mask).toContain("var(--ease-expo)");
    expect(mask).toContain(`blur(${REVEAL_BLUR}px)`);
    expect(rule(".reveal-mask.is-in .reveal-inner")).toContain("blur(0)");
    expect(rule(".reveal-mask.is-in .reveal-inner")).toContain("translateY(0)");
  });

  it("keeps the mask on the word box, not on the paragraph", () => {
    expect(rule(".reveal .reveal-word {")).toContain("overflow: hidden");
  });

  it("turns the whole system off under prefers-reduced-motion", () => {
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.reveal \.reveal-inner \{[^}]*transition: none/,
    );
  });
});

describe("magnetic hover", () => {
  it("never travels further than the cap, however far the pointer gets", () => {
    expect(MAGNET_MAX).toBe(6);
    const far = magnetOffset(4000, -4000);
    expect(Math.abs(far.x)).toBeLessThanOrEqual(MAGNET_MAX);
    expect(Math.abs(far.y)).toBeLessThanOrEqual(MAGNET_MAX);
  });

  it("pulls toward the pointer, in the pointer's direction", () => {
    const right = magnetOffset(40, 0);
    expect(right.x).toBeGreaterThan(0);
    expect(right.y).toBe(0);
    expect(magnetOffset(-40, 0).x).toBeLessThan(0);
    expect(magnetOffset(0, 40).y).toBeGreaterThan(0);
  });

  it("stays still at the centre of the control", () => {
    expect(magnetOffset(0, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe("page transition", () => {
  it("holds the curtain closing for as long as the stylesheet takes to close it", () => {
    expect(css).toContain("--dur-wipe: 340ms;");
    expect(WIPE_MS).toBe(340);
  });

  it("answers a tap on touch instead of leaving the press silent", () => {
    const start = css.indexOf("@media (pointer: coarse)");
    expect(start).toBeGreaterThan(-1);
    expect(css.slice(start, css.indexOf(".app-shell", start))).toContain(".btn:active");
  });
});
