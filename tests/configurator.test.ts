import { beforeEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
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
  requestNote,
  requestPath,
  shareUrl,
  toDesign,
  type ConfiguratorState,
} from "../src/data/configurator";
import { CONFIGURATOR_VIEWS } from "../src/lib/watch-model";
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

  it("builds a readable share link that restores the exact composition", () => {
    const url = shareUrl(configured, "https://horloge.watch/");
    expect(url.startsWith("https://horloge.watch/compose?case=rose&dial=burgundy")).toBe(true);
    const params = new URL(url).searchParams;
    expect(params.get("markers")).toBe("arabic");
    expect(params.get("strap")).toBe("bracelet-steel");
    expect(params.get("engraving")).toBe("A. Mercier 08.12.26");
    // What one client pastes, the next browser opens as the same watch.
    expect(readConfig(new URL(url).search)).toEqual(configured);
  });

  it("still opens a compact c= link sent before the readable form", () => {
    expect(readConfig(`?c=${encodeConfig(configured)}`)).toEqual(configured);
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

describe("configurator camera shots", () => {
  const distance = (id: keyof typeof CONFIGURATOR_VIEWS) => {
    const { position, target } = CONFIGURATOR_VIEWS[id];
    return Math.hypot(
      position[0] - target[0],
      position[1] - target[1],
      position[2] - target[2],
    );
  };

  it("frames every step with its own shot, and the shot answers that step", () => {
    // Case: a three-quarter flank, so the caseband and the crown read as depth.
    const caseShot = CONFIGURATOR_VIEWS.case;
    expect(Math.abs(caseShot.position[0])).toBeGreaterThan(2);

    // Dial: straight down the axis of the dial, closer than the case.
    expect(CONFIGURATOR_VIEWS.dial.position[0]).toBe(0);
    expect(distance("dial")).toBeLessThan(distance("case"));

    // Markers: a macro, close enough that a single index fills the frame.
    expect(distance("markers")).toBeLessThan(2);

    // Strap: pulled back below the dial, off-axis, so the strap falls in silhouette.
    expect(distance("strap")).toBeGreaterThan(distance("case"));
    expect(CONFIGURATOR_VIEWS.strap.target[1]).toBeLessThan(0);
    expect(Math.abs(CONFIGURATOR_VIEWS.strap.position[0])).toBeGreaterThan(2);

    // Engraving: the watch is turned over and the camera sits on the caseback.
    expect(CONFIGURATOR_VIEWS.engraving.spin).toBeCloseTo(Math.PI);
    expect(CONFIGURATOR_VIEWS.engraving.target[2]).toBeLessThan(0);
    expect(distance("engraving")).toBeLessThan(3);
  });

  it("has one shot per step and no stray steps", () => {
    expect(Object.keys(CONFIGURATOR_VIEWS).sort()).toEqual(STEPS.map((step) => step.id).sort());
  });

  it("names the camera move for every step, so the stage can show it", () => {
    for (const step of STEPS) {
      expect(step.shot.length).toBeGreaterThan(8);
    }
    const shots = STEPS.map((step) => step.shot);
    expect(new Set(shots).size).toBe(shots.length);
  });
});

describe("configurator request handoff", () => {
  it("writes the priced composition into the boutique request", () => {
    const note = requestNote(configured);
    expect(note).toContain(formatMoney(configPrice(configured)));
    expect(note).toContain(CONFIRMATION.toLowerCase());
    expect(note).toContain(leadLabel(configWeeks(configured)));
    expect(note).toContain(encodeConfig(configured));
    expect(note).toContain(configured.engraving);
    expect(note.length).toBeLessThanOrEqual(600);

    const path = requestPath(configured, "horizon-34");
    expect(path.startsWith("/boutique?watch=horizon-34&message=")).toBe(true);
    const message = new URL(path, "https://horloge.watch").searchParams.get("message");
    expect(message).toBe(note);
  });

  it("reads spelled-out parameters as well as the compact code", () => {
    expect(readConfig("?case=gold&dial=midnight&markers=arabic&strap=bracelet-steel&engraving=For%20A.")).toEqual({
      case: "gold",
      dial: "midnight",
      markers: "arabic",
      strap: "bracelet-steel",
      engraving: "For A.",
    });
    expect(readConfig("?case=gold")).toEqual({ ...DEFAULT_CONFIG, case: "gold" });
  });
});

describe("configurator funnel events", () => {
  const memory = (): Storage => {
    const map = new Map<string, string>();
    return {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
      clear: () => map.clear(),
      key: (index: number) => Array.from(map.keys())[index] ?? null,
      get length() {
        return map.size;
      },
    } as Storage;
  };

  it("delivers the three events to the sink with one session and visitor id", async () => {
    const sink: Array<Record<string, unknown>> = [];
    const fake = {
      localStorage: memory(),
      sessionStorage: memory(),
      dataLayer: [] as unknown[],
      dispatchEvent: (event: Event) => {
        sink.push((event as CustomEvent<Record<string, unknown>>).detail);
        return true;
      },
    };
    (globalThis as unknown as { window?: unknown }).window = fake;
    try {
      fake.localStorage.setItem("horloge-consent", "all");
      const { track, sessionId, visitorId } = await import("../src/lib/analytics");
      track("configurator_step_view", { step: "case", index: 1, price: 22950 });
      track("configurator_option_select", { step: "case", option: "gold", price: 23250 });
      track("configurator_share", { method: "link" });

      expect(sink.map((row) => row.event)).toEqual([
        "configurator_step_view",
        "configurator_option_select",
        "configurator_share",
      ]);
      expect(sink[0].session).toBe(sessionId());
      expect(sink[0].visitor).toBe(visitorId());
      expect(String(sink[0].session)).not.toBe("");
      expect(fake.dataLayer).toHaveLength(3);
      expect(sink[2].method).toBe("link");
    } finally {
      delete (globalThis as unknown as { window?: unknown }).window;
    }
  });

  it("sends nothing without full consent", async () => {
    const sink: unknown[] = [];
    const fake = {
      localStorage: memory(),
      sessionStorage: memory(),
      dispatchEvent: (event: Event) => {
        sink.push(event);
        return true;
      },
    };
    (globalThis as unknown as { window?: unknown }).window = fake;
    try {
      fake.localStorage.setItem("horloge-consent", "essential");
      const { track } = await import("../src/lib/analytics");
      track("configurator_step_view", { step: "case" });
      expect(sink).toHaveLength(0);
    } finally {
      delete (globalThis as unknown as { window?: unknown }).window;
    }
  });

  it("keeps the page on the reporting taxonomy", () => {
    const page = readFileSync(new URL("../src/pages/Configurator.tsx", import.meta.url), "utf8");
    expect(page).toContain('"configurator_step_view"');
    expect(page).toContain('"configurator_option_select"');
    expect(page).toContain('"configurator_share"');
    expect(page).not.toContain("configurator_step_viewed");
    expect(page).not.toContain("configurator_option_selected");
    expect(page).not.toContain("configurator_saved");
  });
});
