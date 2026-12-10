import { describe, expect, it } from "vitest";
import { composeMeta } from "../src/config/seo";
import { DEFAULT_CONFIG, configPrice, formatMoney, type ConfiguratorState } from "../src/data/configurator";
import { cappedPixelRatio, deviceTier, qualityTier, tierQuality } from "../src/lib/watch-quality";
import { readStage, reportStage, resetStage } from "../src/lib/stage-load";

const COMPOSED: ConfiguratorState = {
  case: "gold",
  dial: "midnight",
  markers: "arabic",
  strap: "alligator-noir",
  engraving: "A. M. 1962",
};

describe("level of detail", () => {
  it("gives each device class the model its hardware can carry", () => {
    expect(qualityTier({ width: 1440, memory: 8, cores: 8 })).toBe("high");
    expect(qualityTier({ width: 1024, memory: 8, cores: 8 })).toBe("medium");
    expect(qualityTier({ width: 390, memory: 6, cores: 6 })).toBe("medium");
    expect(qualityTier({ width: 390, memory: 2, cores: 4 })).toBe("low");
  });

  const base = {
    width: 1440,
    memory: 8,
    cores: 8,
    webgl: true,
    softwareGL: false,
    saveData: false,
    lowPower: false,
  };

  it("sends a software rasteriser the poster, not a live loop", () => {
    // SwiftShader draws the scene correctly and costs seconds of main thread
    // doing it. The still is the right answer; the opt-in gives the loop back.
    expect(deviceTier({ ...base, softwareGL: true })).toBe("poster");
  });

  it("sends low-power and data-saver devices the poster", () => {
    expect(deviceTier({ ...base, lowPower: true })).toBe("poster");
    expect(deviceTier({ ...base, saveData: true })).toBe("poster");
    expect(deviceTier({ ...base, webgl: false })).toBe("poster");
  });

  it("caps the pixel ratio at the tier ceiling, whatever the display reports", () => {
    // A 3x phone display and a 2x laptop are both drawn at the tier's cap, and
    // a 1x display is never upscaled: the cap applies on every resize, not
    // only at mount, because devicePixelRatio moves with zoom and display.
    expect(cappedPixelRatio("high", 3)).toBe(2);
    expect(cappedPixelRatio("medium", 3)).toBe(1.75);
    expect(cappedPixelRatio("low", 3)).toBe(1.35);
    expect(cappedPixelRatio("high", 1)).toBe(1);
    expect(cappedPixelRatio("low", 0)).toBe(1);
  });

  it("maps the three live tiers onto the three quality bands", () => {
    expect(deviceTier(base)).toBe("high");
    expect(deviceTier({ ...base, width: 834, memory: 4, cores: 6 })).toBe("mid");
    expect(deviceTier({ ...base, width: 390, memory: 2, cores: 4 })).toBe("low");
    expect(tierQuality("high")).toBe("high");
    expect(tierQuality("mid")).toBe("medium");
    expect(tierQuality("low")).toBe("low");
    expect(tierQuality("poster")).toBe("low");
  });
});

describe("composition metadata for shared links", () => {
  it("names the metal, dial and live price in the title", () => {
    const meta = composeMeta(COMPOSED);
    expect(meta.title).toContain("Yellow gold");
    expect(meta.title).toContain("Midnight");
    expect(meta.title).toContain(formatMoney(configPrice(COMPOSED)));
  });

  it("keeps title and description inside the length limits", () => {
    const meta = composeMeta(COMPOSED);
    expect(meta.title.length).toBeLessThanOrEqual(65);
    expect(meta.description.length).toBeLessThanOrEqual(160);
  });

  it("names the engraving and stays out of the index behind /compose", () => {
    const meta = composeMeta(COMPOSED);
    expect(meta.description).toContain("A. M. 1962");
    expect(meta.path).toBe("/compose");
    expect(meta.noindex).toBe(true);
  });
});

describe("stage load telemetry", () => {
  it("reports only the milestones it reached, and never goes backwards", () => {
    resetStage();
    expect(readStage().percent).toBe(0);

    reportStage("engine");
    const engine = readStage().percent;
    reportStage("engine");
    expect(readStage().percent).toBe(engine);

    reportStage("model");
    const model = readStage().percent;
    reportStage("environment");
    expect(readStage().percent).toBe(model);

    reportStage("ready");
    expect(readStage()).toEqual({ percent: 100, label: "Ready", ready: true });
    reportStage("engine");
    expect(readStage().percent).toBe(100);
  });
});
