import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { WatchFace } from "../src/components/watch/WatchFace";

import {
  ACTS,
  BALANCE_AMPLITUDE,
  EXPLODED_PARTS,
  leaderOpacityAt,
  lightStateAt,
  soundLevelAt,
  BALANCE_HZ,
  balanceAngle,
  DESKTOP_PATH,
  MOBILE_PATH,
  actAt,
  actProgress,
  explodeAt,
  gearAngle,
  hairspringAngle,
  pathsFor,
  sampleKeyframes,
  wantsExtremeMacro,
} from "../src/lib/journey";

const distance = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Half the frame height covered by the target plane, in watch units. */
const halfFrameHeight = (fov: number, distance: number) =>
  Math.tan((fov * Math.PI) / 360) * distance;

describe("act ranges", () => {
  it("tiles the whole story with no gap and no overlap", () => {
    expect(ACTS[0].start).toBe(0);
    for (let i = 1; i < ACTS.length; i += 1) {
      expect(ACTS[i].start).toBeCloseTo(ACTS[i - 1].end, 10);
    }
    expect(ACTS[ACTS.length - 1].end).toBe(1);
  });

  it("matches the brief's boundaries: 25 / 65 / 85 percent", () => {
    expect(ACTS.map((act) => act.end)).toEqual([0.25, 0.65, 0.85, 1]);
  });

  it("resolves a progress value to the act that contains it", () => {
    expect(actAt(0).id).toBe("meridian");
    expect(actAt(0.24).id).toBe("meridian");
    expect(actAt(0.25).id).toBe("measure");
    expect(actAt(0.649).id).toBe("measure");
    expect(actAt(0.65).id).toBe("escapement");
    expect(actAt(0.849).id).toBe("escapement");
    expect(actAt(0.85).id).toBe("inheritance");
    expect(actAt(1).id).toBe("inheritance");
  });

  it("clamps out-of-range and NaN progress instead of throwing", () => {
    expect(actAt(-3).id).toBe("meridian");
    expect(actAt(9).id).toBe("inheritance");
    expect(actAt(Number.NaN).id).toBe("meridian");
    expect(actProgress(0.25)).toBe(0);
    expect(actProgress(0.85)).toBe(0);
    expect(actProgress(1)).toBe(1);
  });
});

describe.each([
  ["desktop", DESKTOP_PATH],
  ["mobile", MOBILE_PATH],
] as const)("%s camera path", (_name, path) => {
  it("starts at 0, ends at 1 and is ordered", () => {
    expect(path[0].at).toBe(0);
    expect(path[path.length - 1].at).toBe(1);
    for (let i = 1; i < path.length; i += 1) {
      expect(path[i].at).toBeGreaterThan(path[i - 1].at);
    }
  });

  it("reproduces every key exactly at its own progress", () => {
    for (const key of path) {
      const sampled = sampleKeyframes(path, key.at);
      expect(sampled.position[0]).toBeCloseTo(key.position[0], 6);
      expect(sampled.position[1]).toBeCloseTo(key.position[1], 6);
      expect(sampled.position[2]).toBeCloseTo(key.position[2], 6);
      expect(sampled.fov).toBeCloseTo(key.fov, 6);
      expect(sampled.explode).toBeCloseTo(key.explode, 6);
      expect(sampled.sweep).toBeCloseTo(key.sweep, 6);
    }
  });

  it("never jumps: 1000 samples move the camera in small steps", () => {
    let previous = sampleKeyframes(path, 0);
    let biggest = 0;
    for (let i = 1; i <= 1000; i += 1) {
      const next = sampleKeyframes(path, i / 1000);
      const step = distance(previous.position, next.position);
      biggest = Math.max(biggest, step);
      expect(Math.abs(next.fov - previous.fov)).toBeLessThan(1);
      expect(Math.abs(next.explode - previous.explode)).toBeLessThan(0.1);
      previous = next;
    }
    // A 0.1% step in progress may not move the lens more than a tenth of a unit.
    expect(biggest).toBeLessThan(0.1);
  });

  it("opens the watch during Act II and closes it by the end", () => {
    expect(explodeAt(0, path)).toBe(0);
    const mid = sampleKeyframes(path, 0.5);
    expect(mid.explode).toBe(1);
    expect(sampleKeyframes(path, 1).explode).toBe(0);
    // Still open while the escapement is being read.
    expect(sampleKeyframes(path, 0.76).explode).toBeGreaterThan(0.9);
  });

  it("frames tight on the meridian at the start and wide on the bench at the end", () => {
    const opening = path[0];
    const closing = path[path.length - 1];
    const openFrame = halfFrameHeight(opening.fov, distance(opening.position, opening.target));
    const closeFrame = halfFrameHeight(closing.fov, distance(closing.position, closing.target));
    // Act I is a push into the meridian — the case is larger than the frame.
    expect(openFrame).toBeLessThan(0.9);
    // Act IV is a still life: the case reads at about 0.9 units across, so the
    // closing frame holds the whole watch with room for the bench.
    expect(closeFrame).toBeGreaterThan(1);
    expect(closeFrame / openFrame).toBeGreaterThan(3);
  });

  it("fades the guilloché out for the escapement and back for the still life", () => {
    expect(sampleKeyframes(path, 0.76).guilloche).toBe(0);
    expect(sampleKeyframes(path, 1).guilloche).toBeGreaterThan(0.2);
  });
});

describe("mobile mandate", () => {
  it("gives every desktop act a mobile key inside the same act", () => {
    for (const act of ACTS) {
      const keys = MOBILE_PATH.filter(
        (key) => key.at >= act.start && key.at <= act.end,
      );
      expect(keys.length).toBeGreaterThan(0);
    }
  });

  it("stands the phone camera further back at every act boundary", () => {
    for (const at of [0.25, 0.65, 0.85, 1]) {
      const desktop = sampleKeyframes(DESKTOP_PATH, at);
      const mobile = sampleKeyframes(MOBILE_PATH, at);
      expect(distance(mobile.position, mobile.target)).toBeGreaterThan(
        distance(desktop.position, desktop.target),
      );
    }
  });

  it("skips the extreme escapement macro on a phone", () => {
    const closest = (path: typeof DESKTOP_PATH, at: number) => {
      const key = sampleKeyframes(path, at);
      return distance(key.position, key.target);
    };
    // Desktop dives to within a hairspring's width of the balance.
    expect(closest(DESKTOP_PATH, 0.76)).toBeLessThan(1);
    // The phone never goes closer than a hand's distance.
    for (let at = 0.65; at <= 0.86; at += 0.01) {
      expect(closest(MOBILE_PATH, at)).toBeGreaterThan(1.5);
    }
  });

  it("picks the path from the viewport kind", () => {
    expect(pathsFor("narrow")).toBe(MOBILE_PATH);
    expect(pathsFor("wide")).toBe(DESKTOP_PATH);
  });

  it("only asks for the extreme macro where the GPU can resolve it", () => {
    expect(wantsExtremeMacro("wide")).toBe(true);
    expect(wantsExtremeMacro("narrow", 4)).toBe(false);
    expect(wantsExtremeMacro("narrow", undefined)).toBe(false);
    expect(wantsExtremeMacro("narrow", 8)).toBe(true);
  });
});

describe("escapement", () => {
  it("beats four times a second at 240 degrees of amplitude", () => {
    expect(BALANCE_HZ).toBe(4);
    const period = 1 / BALANCE_HZ;
    expect(balanceAngle(0)).toBeCloseTo(0, 10);
    expect(balanceAngle(period / 4)).toBeCloseTo(BALANCE_AMPLITUDE, 6);
    expect(balanceAngle(period / 2)).toBeCloseTo(0, 6);
    expect(balanceAngle((period * 3) / 4)).toBeCloseTo(-BALANCE_AMPLITUDE, 6);
    expect(balanceAngle(period)).toBeCloseTo(0, 6);
    // 240 degrees of swing each way is 4.19 radians.
    expect(BALANCE_AMPLITUDE).toBeCloseTo((240 * Math.PI) / 180, 1);
  });

  it("runs the train wheels continuously, not stepped", () => {
    expect(gearAngle(0, 0.5)).toBe(0);
    expect(gearAngle(1, 0.5)).toBeCloseTo(Math.PI, 8);
    expect(gearAngle(2, 0.5) - gearAngle(1, 0.5)).toBeCloseTo(Math.PI, 8);
  });

  it("moves the hairspring with the balance, a touch behind it", () => {
    expect(Math.abs(hairspringAngle(0.3))).toBeLessThanOrEqual(0.35);
    const later = hairspringAngle(0.3);
    const earlier = hairspringAngle(0.28);
    expect(later).not.toBe(earlier);
  });
});

describe("dial print", () => {
  const design = {
    caseMetal: "steel",
    dial: "#f4efe6",
    dialText: "#12100e",
    markers: "baton",
    hands: "dauphine",
    bezel: "none",
    strap: "leather",
    strapColor: "#12100e",
  } as const;

  // The stacked fallback lays copy over the drawing, so its printed brand and
  // "GENÈVE" sat on top of the act's own text. Below product size the dial print
  // is dropped: it is illegible there and it was the overlap the browser check saw.
  it("carries no printed brand at poster size", () => {
    const markup = renderToStaticMarkup(createElement(WatchFace, { ...design, size: 260 }));
    expect(markup).not.toContain("GENÈVE");
  });

  it("prints no date numeral at poster size", () => {
    const markup = renderToStaticMarkup(createElement(WatchFace, { ...design, size: 260 }));
    expect(markup).not.toContain(">18<");
  });

  it("keeps the printed brand at full product size", () => {
    const markup = renderToStaticMarkup(createElement(WatchFace, { ...design, size: 420 }));
    expect(markup).toContain("GENÈVE");
  });
});

describe("one clock: camera, light, copy and sound on the same scrub", () => {
  const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

  it("turns at least 30° through Act II on both the desktop and the phone path", () => {
    const measure = ACTS[1];
    for (const path of [DESKTOP_PATH, MOBILE_PATH]) {
      const turn = sampleKeyframes(path, measure.end).spin - sampleKeyframes(path, measure.start).spin;
      expect((turn * 180) / Math.PI).toBeGreaterThanOrEqual(30);
    }
  });

  it("has the case fully open inside Act II on both paths", () => {
    for (const path of [DESKTOP_PATH, MOBILE_PATH]) {
      expect(sampleKeyframes(path, ACTS[1].start).explode).toBeLessThan(0.1);
      expect(sampleKeyframes(path, 0.5).explode).toBeCloseTo(1, 5);
      expect(sampleKeyframes(path, 0.6).explode).toBeCloseTo(1, 5);
    }
  });

  it("samples the light between keys instead of switching it at an act edge", () => {
    let previous = lightStateAt(0);
    for (let step = 1; step <= 1000; step += 1) {
      const next = lightStateAt(step / 1000);
      // A switched rig would jump at 0.25 / 0.65 / 0.85; a scrubbed one cannot.
      expect(Math.abs(next.key - previous.key)).toBeLessThan(0.01);
      expect(Math.abs(next.fill - previous.fill)).toBeLessThan(0.01);
      expect(Math.abs(next.rim - previous.rim)).toBeLessThan(0.01);
      expect(next.key).toBeGreaterThan(0);
      expect(next.fill).toBeGreaterThan(0);
      expect(next.rim).toBeGreaterThan(0);
      previous = next;
    }
  });

  it("gives the same light for the same progress, in either direction", () => {
    expect(lightStateAt(0.42)).toEqual(lightStateAt(0.42));
    expect(lightStateAt(-2)).toEqual(lightStateAt(0));
    expect(lightStateAt(4)).toEqual(lightStateAt(1));
    // The escapement is the sculpted act: less fill than the measure before it.
    expect(lightStateAt(0.7).fill).toBeLessThan(lightStateAt(0.5).fill);
    // The closing sweep relights from a warmer, softer key.
    expect(lightStateAt(1).key).toBeLessThan(lightStateAt(0.7).key);
  });

  it("draws the leaders only while the case is open", () => {
    expect(leaderOpacityAt(0)).toBe(0);
    expect(leaderOpacityAt(0.24)).toBe(0);
    expect(leaderOpacityAt(0.34)).toBe(1);
    expect(leaderOpacityAt(0.5)).toBe(1);
    expect(leaderOpacityAt(0.66)).toBe(0);
    expect(leaderOpacityAt(1)).toBe(0);
  });

  it("names each exploded part with a single line of spec", () => {
    expect(EXPLODED_PARTS.map((part) => part.id)).toEqual([
      "crystal",
      "bezel",
      "dial",
      "hands",
      "movement",
    ]);
    for (const part of EXPLODED_PARTS) {
      expect(part.label.length).toBeGreaterThan(2);
      expect(part.spec.length).toBeGreaterThan(12);
    }
  });

  it("brings the escapement forward in its act and lets it recede after", () => {
    const opening = soundLevelAt(0.15).tick;
    const measure = soundLevelAt(0.5).tick;
    const escapement = soundLevelAt(0.7).tick;
    const inheritance = soundLevelAt(1).tick;
    expect(measure).toBeGreaterThan(opening);
    expect(escapement).toBeGreaterThan(measure);
    expect(inheritance).toBeLessThan(escapement);
    for (let step = 0; step <= 100; step += 1) {
      const level = soundLevelAt(step / 100);
      expect(level.tick).toBeGreaterThanOrEqual(0);
      expect(level.tick).toBeLessThanOrEqual(1);
      expect(level.room).toBeGreaterThan(0);
      expect(level.room).toBeLessThanOrEqual(1);
    }
  });

  it("keeps one scrub in the story module, and tweens copy and finale inside it", () => {
    const story = source("../src/lib/scroll-story.ts");
    // One, not two: a second scrub would put the copy on a different clock.
    const code = story
      .split("\n")
      .filter((line) => !line.trim().startsWith("*") && !line.trim().startsWith("//"))
      .join("\n");
    expect(code.match(/scrub:/g)?.length).toBe(1);
    expect(story.match(/scrollTrigger:\s*\{/g)?.length).toBe(1);
    expect(story).not.toContain("createPanelTimeline");
    const builder = story.slice(
      story.indexOf("const build ="),
      story.indexOf('mm.add("(prefers-reduced-motion: reduce)"'),
    );
    expect(builder).toContain("panels.forEach");
    expect(builder).toContain("finale,");
    expect(builder).toContain("story,");
  });

  it("reveals the closing call to action from the timeline, not from a CSS act state", () => {
    const css = source("../src/index.css");
    expect(css).not.toContain('.journey-pin[data-act="inheritance"] .journey-finale');
    expect(css).toContain(".journey-finale.is-live");
    const page = source("../src/components/sections/Journey.tsx");
    expect(page).toContain("finale: finaleRef.current");
    expect(page).toContain('className="journey-leaders"');
  });
});
