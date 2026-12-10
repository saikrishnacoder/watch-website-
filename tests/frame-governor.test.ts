import { describe, expect, it } from "vitest";
import { createFrameGovernor, governedPixelRatio } from "../src/lib/frame-governor";

/** Feed `count` frames of `ms` each, starting at `from`, and collect decisions. */
function run(
  governor: ReturnType<typeof createFrameGovernor>,
  from: number,
  ms: number,
  count: number,
) {
  const decisions = [];
  for (let i = 0; i < count; i += 1) {
    const decision = governor.sample(from + i * ms, ms);
    if (decision) decisions.push(decision);
  }
  return decisions;
}

describe("frame governor", () => {
  it("leaves a stage that holds 60fps alone", () => {
    const governor = createFrameGovernor();
    const decisions = run(governor, 0, 16.7, 240);
    expect(decisions.length).toBeGreaterThan(2);
    expect(decisions.every((d) => d.fps >= 55 && !d.degrade)).toBe(true);
    expect(governor.degraded).toBe(false);
  });

  it("drops resolution once when frames run below 40fps", () => {
    const governor = createFrameGovernor();
    const decisions = run(governor, 0, 33, 120);
    const degradations = decisions.filter((d) => d.degrade);
    expect(degradations).toHaveLength(1);
    expect(degradations[0].fps).toBeLessThan(40);
    expect(governor.degraded).toBe(true);
  });

  it("reports the measured frame rate, not the target", () => {
    const governor = createFrameGovernor();
    const decisions = run(governor, 0, 20, 100);
    // 20ms frames are 50fps; the window closes on its own frame, so allow two.
    expect(Math.abs(decisions[0].fps - 50)).toBeLessThanOrEqual(2);
  });

  it("ignores a single long frame inside a fast window", () => {
    const governor = createFrameGovernor();
    const decisions = [];
    for (let i = 0; i < 60; i += 1) {
      // 58 frames at 16ms, two hitches of 90ms — a tab switch, not a slow scene.
      const ms = i === 10 || i === 40 ? 90 : 16;
      const decision = governor.sample(i * 16, ms);
      if (decision) decisions.push(decision);
    }
    expect(decisions.every((d) => !d.degrade)).toBe(true);
    expect(governor.degraded).toBe(false);
  });

  it("never degrades twice, even if the stage stays slow", () => {
    const governor = createFrameGovernor();
    run(governor, 0, 33, 60);
    const later = run(governor, 60 * 33, 33, 200);
    expect(governor.degraded).toBe(true);
    expect(later.some((d) => d.degrade)).toBe(false);
  });

  it("resets a window without clearing the degradation", () => {
    const governor = createFrameGovernor();
    run(governor, 0, 33, 60);
    expect(governor.degraded).toBe(true);
    governor.reset(5000);
    expect(governor.sample(5010, 16)).toBeNull();
    expect(governor.degraded).toBe(true);
  });

  it("caps the pixel ratio at 1 once degraded, and never raises it", () => {
    expect(governedPixelRatio(2, false)).toBe(2);
    expect(governedPixelRatio(1.75, false)).toBe(1.75);
    expect(governedPixelRatio(2, true)).toBe(1);
    expect(governedPixelRatio(1.5, true)).toBe(1);
    expect(governedPixelRatio(0.5, true)).toBe(0.5);
  });
});
