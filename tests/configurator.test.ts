import { beforeEach, describe, expect, it } from "vitest";
import {
  BASE_PRICE,
  BASE_WEEKS,
  CONFIRMATION,
  DEFAULT_CONFIG,
  ENGRAVING_LIMIT,
  ENGRAVING_PRICE,
  STEPS,
  benchStaysStill,
  configPrice,
  configWeeks,
  decodeConfig,
  encodeConfig,
  formatMoney,
  leadLabel,
  normaliseEngraving,
  priceBreakdown,
  readConfig,
  shareUrl,
  toDesign,
  type ConfiguratorState,
} from "../src/data/configurator";
import { metaForPath, sitemapRoutes } from "../src/config/seo";

const configured: ConfiguratorState = {
  case: "rose",
  dial: "burgundy",
  markers: "arabic",
  strap: "bracelet-steel",
  engraving: "A. Mercier 08.12.26",
};

describe("configurator url code", () => {
  it("round-trips every choice, including an engraved line with spaces and dots", () => {
    expect(decodeConfig(encodeConfig(configured))).toEqual(configured);
  });

  it("round-trips accents and an empty engraving", () => {
    const accented = { ...configured, engraving: "Geneviève — 1924" };
    expect(decodeConfig(encodeConfig(accented))).toEqual(accented);
    expect(decodeConfig(encodeConfig(DEFAULT_CONFIG))).toEqual(DEFAULT_CONFIG);
  });

  it("falls back to the opening composition on an unknown or missing code", () => {
    expect(decodeConfig("")).toEqual(DEFAULT_CONFIG);
    expect(decodeConfig(null)).toEqual(DEFAULT_CONFIG);
    expect(decodeConfig("platinum.ivory.baton.alligator-noir")).toEqual({
      ...DEFAULT_CONFIG,
      dial: "ivory",
      strap: "alligator-noir",
    });
  });

  it("reads the code out of a query string and refuses to guess at junk", () => {
    expect(readConfig(`?c=${encodeConfig(configured)}`)).toEqual(configured);
    expect(readConfig("?utm=x")).toEqual(DEFAULT_CONFIG);
    expect(decodeConfig("%%%")).toEqual(DEFAULT_CONFIG);
  });

  it("builds an absolute share link on the compose route", () => {
    const url = shareUrl(configured, "https://horloge.watch/");
    expect(url.startsWith("https://horloge.watch/compose?c=")).toBe(true);
    expect(new URL(url).searchParams.get("c")).toBe(encodeConfig(configured));
  });
});

describe("configurator pricing and lead time", () => {
  it("adds each chosen option to the base price", () => {
    const plain: ConfiguratorState = {
      case: "steel",
      dial: "ivory",
      markers: "baton",
      strap: "alligator-noir",
      engraving: "",
    };
    expect(configPrice(plain)).toBe(BASE_PRICE);
    expect(configPrice(configured)).toBe(BASE_PRICE + 7900 + 300 + 650 + 1450 + ENGRAVING_PRICE);
  });

  it("charges the engraving only when a line is set", () => {
    const blank = configPrice({ ...configured, engraving: "   " });
    expect(blank).toBe(configPrice({ ...configured, engraving: "" }));
    expect(blank).toBe(configPrice(configured) - ENGRAVING_PRICE);
  });

  it("prices a whole composition as the sum of its rows", () => {
    const { rows, total } = priceBreakdown(configured);
    expect(rows.reduce((sum, row) => sum + row.amount, 0)).toBe(total);
    expect(total).toBe(configPrice(configured));
  });

  it("matches the figures the page prints for the opening composition and the yellow-gold case", () => {
    expect(formatMoney(configPrice(DEFAULT_CONFIG))).toBe("$22,950");
    expect(formatMoney(configPrice({ ...DEFAULT_CONFIG, case: "gold" }))).toBe("$23,250");
    expect(formatMoney(BASE_PRICE)).toBe("$14,800");
  });

  it("moves the lead time with the metal and the engraving", () => {
    expect(configWeeks({ ...DEFAULT_CONFIG, case: "steel", strap: "alligator-noir", engraving: "" })).toBe(BASE_WEEKS);
    expect(configWeeks(configured)).toBe(BASE_WEEKS + 2 + 1 + 1);
    expect(leadLabel(1)).toBe("1 week");
    expect(leadLabel(9)).toBe("9 weeks");
  });

  it("formats the price in the site's own currency", () => {
    expect(formatMoney(14800)).toBe("$14,800");
    expect(formatMoney(21600)).toBe("$21,600");
  });
});

describe("configurator design and engraving rules", () => {
  it("maps the composition onto the model's design vocabulary", () => {
    const design = toDesign(configured);
    expect(design.caseMetal).toBe("rose");
    expect(design.dial).toBe("#6b1d2a");
    expect(design.markers).toBe("arabic");
    expect(design.strap).toBe("bracelet");
    expect(design.strapColor).toBe("#c5c7ca");
  });

  it("keeps the engraved line to one line and the character limit", () => {
    expect(normaliseEngraving("  two\nlines  ")).toBe("two lines");
    expect(normaliseEngraving("a".repeat(ENGRAVING_LIMIT + 8))).toHaveLength(ENGRAVING_LIMIT);
    expect(normaliseEngraving("<b>hi</b>")).not.toMatch(/[<>]/);
  });

  it("runs five steps in order, ending on the caseback", () => {
    expect(STEPS.map((step) => step.id)).toEqual(["case", "dial", "markers", "strap", "engraving"]);
    expect(STEPS.map((step) => step.index)).toEqual([1, 2, 3, 4, 5]);
    expect(CONFIRMATION).toBe("Atelier confirmation within two days");
  });

  it("keeps the bench still where a spinning loop would starve the page", () => {
    // Regression: a software rasteriser used to spin the bench forever, so the
    // page took tens of seconds to answer a click.
    expect(benchStaysStill({ reduceMotion: false, softwareGL: true })).toBe(true);
    expect(benchStaysStill({ reduceMotion: true, softwareGL: false })).toBe(true);
    expect(benchStaysStill({ reduceMotion: false, softwareGL: false })).toBe(false);
  });
});

describe("configurator page metadata", () => {
  it("is indexable with its own title and description", () => {
    const meta = metaForPath("/compose");
    expect(meta.title).toMatch(/Compose your Horizon 34/);
    expect(meta.description.length).toBeLessThanOrEqual(160);
  });

  it("appears once in the sitemap", () => {
    expect(sitemapRoutes().filter((route) => route.path === "/compose")).toHaveLength(1);
  });
});
