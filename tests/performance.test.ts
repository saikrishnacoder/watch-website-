import { describe, expect, it } from "vitest";
import { composeMeta } from "../src/config/seo";
import { DEFAULT_CONFIG, configPrice, formatMoney, type ConfiguratorState } from "../src/data/configurator";
import { qualityTier } from "../src/lib/watch-quality";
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
