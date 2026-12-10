/**
 * Pre-launch QA: the checks that must keep passing once the maison is public.
 *
 * Every rule here reads the real source of truth (seo.ts, the data modules,
 * index.html and public/) rather than a copy, so a new page or link cannot
 * ship without being measured.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { metaForPath, sitemapRoutes, type PageMeta } from "../src/config/seo";
import { imageSrcSet, imageVariant } from "../src/lib/images";
import { boutiques } from "../src/data/boutiques";
import { collectionLines, journal, products } from "../src/config/site";

const ROOT = process.cwd();

const TITLE_MAX = 60;
const DESCRIPTION_MIN = 50;
const DESCRIPTION_MAX = 160;

/** Routes the site renders but keeps out of the sitemap (tools and legal states). */
const NOINDEX_ROUTES = ["/compare", "/wishlist", "/find", "/finder", "/motion", "/services", "/this-page-does-not-exist"];

function publicRoutes(): string[] {
  return sitemapRoutes().map((route) => route.path);
}

function readSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) readSourceFiles(full, acc);
    else if (/\.(tsx?|html)$/.test(entry.name)) acc.push(full);
  }
  return acc;
}

/** Every internal URL the app can render, with data-driven slugs expanded. */
function internalLinks(): string[] {
  const links = new Set<string>(["/"]);

  for (const route of publicRoutes()) links.add(route);
  for (const route of NOINDEX_ROUTES) if (route !== "/this-page-does-not-exist") links.add(route);
  for (const line of collectionLines) links.add(`/collection/${line.slug}`);
  for (const product of products) {
    links.add(`/watch/${product.slug}`);
    links.add(`/boutique?watch=${product.slug}`);
  }
  for (const article of journal) links.add(`/journal/${article.slug}`);

  for (const file of readSourceFiles(path.join(ROOT, "src"))) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/(?:to|href)=["'](\/[^"'`]*?)["']/g)) links.add(match[1]);
    // Template links: `/collection/${line.slug}` and `/watch/${product.slug}`
    for (const match of source.matchAll(/(?:to|href)=\{`(\/[a-z-]+)\/\$\{/g)) {
      const base = match[1];
      const values = base === "/collection" ? collectionLines.map((l) => l.slug)
        : base === "/watch" ? products.map((p) => p.slug)
        : base === "/journal" ? journal.map((a) => a.slug)
        : [];
      for (const slug of values) links.add(`${base}/${slug}`);
    }
  }

  return [...links];
}

describe("pre-launch: routes and metadata", () => {
  const routes = publicRoutes();

  it("lists every published route in the sitemap without duplicates", () => {
    expect(routes.length).toBeGreaterThan(0);
    expect(new Set(routes).size).toBe(routes.length);
  });

  it("resolves every published route (no soft 404) and marks it indexable", () => {
    for (const route of routes) {
      const meta = metaForPath(route);
      expect(meta.title, route).not.toBe("Page not found");
      expect(meta.noindex, route).toBe(false);
      expect(meta.path, route).toBe(route === "/" ? "/" : route);
    }
  });

  it("keeps tool pages and the 404 out of the sitemap", () => {
    for (const route of ["/compare", "/wishlist", "/find", "/this-page-does-not-exist"]) {
      expect(metaForPath(route).noindex, route).toBe(true);
      expect(routes, route).not.toContain(route);
    }
  });

  it("gives every route a unique title within the length limit", () => {
    const seen = new Map<string, string>();
    const problems: string[] = [];
    for (const route of routes) {
      const { title } = metaForPath(route);
      if (title.length > TITLE_MAX) problems.push(`${route}: title ${title.length} chars — "${title}"`);
      const previous = seen.get(title);
      if (previous) problems.push(`${route}: title duplicates ${previous}`);
      seen.set(title, route);
    }
    expect(problems).toEqual([]);
  });

  it("gives every route a unique description within the length limits", () => {
    const seen = new Map<string, string>();
    const problems: string[] = [];
    for (const route of routes) {
      const { description } = metaForPath(route);
      if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
        problems.push(`${route}: description ${description.length} chars`);
      }
      if (/…$|\.\.\.$/.test(description)) problems.push(`${route}: description is truncated`);
      const previous = seen.get(description);
      if (previous) problems.push(`${route}: description duplicates ${previous}`);
      seen.set(description, route);
    }
    expect(problems).toEqual([]);
  });

  it("self-references canonical, og:url and og:image on every route", () => {
    for (const route of routes) {
      const meta: PageMeta = metaForPath(route);
      expect(meta.path.startsWith("/")).toBe(true);
      expect(meta.image).toMatch(/^https:\/\/[^/]+\/og-image\.png$/);
    }
  });
});

describe("pre-launch: internal links", () => {
  it("points every internal link at a page that exists", () => {
    const broken: string[] = [];
    for (const link of internalLinks()) {
      if (!link.startsWith("/")) continue;
      if (/^\/(fonts|generated|assets|animations)\//.test(link)) continue;
      if (link.startsWith("/#") || link === "/favicon.svg" || link === "/og-image.png") continue;
      if (link === "/rss.xml") continue;
      const target = link.split("?")[0].split("#")[0];
      const meta = metaForPath(target);
      if (meta.title === "Page not found") broken.push(link);
    }
    expect(broken).toEqual([]);
  });

  it("uses root-relative hrefs in the no-JS fallback that all resolve", () => {
    const html = readFileSync(path.join(ROOT, "index.html"), "utf8");
    const broken: string[] = [];
    for (const match of html.matchAll(/href="(\/[^"%]*)"/g)) {
      const target = match[1].split("?")[0].split("#")[0];
      if (/^\/(fonts|generated|assets|animations)\//.test(target)) continue;
      if (target.endsWith(".xml") || target.endsWith(".svg") || target.endsWith(".png")) continue;
      if (metaForPath(target).title === "Page not found") broken.push(target);
    }
    expect(broken).toEqual([]);
  });
});

describe("pre-launch: copy and assets", () => {
  const scanned = [
    ...readSourceFiles(path.join(ROOT, "src")),
    path.join(ROOT, "index.html"),
    path.join(ROOT, "public", "robots.txt"),
    path.join(ROOT, "public", "sitemap.xml"),
    path.join(ROOT, "public", "rss.xml"),
  ];

  it("has no placeholder domain or filler copy anywhere", () => {
    const banned = [/horloge\.example/i, /lorem ipsum/i, /\bTODO\b/, /\bFIXME\b/, /coming soon/i];
    const hits: string[] = [];
    for (const file of scanned) {
      const text = readFileSync(file, "utf8");
      for (const pattern of banned) {
        if (pattern.test(text)) hits.push(`${path.relative(ROOT, file)}: ${pattern}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("ships a favicon and an apple-touch-icon declared in the document head", () => {
    const html = readFileSync(path.join(ROOT, "index.html"), "utf8");
    expect(html).toMatch(/<link rel="icon"[^>]+href="\/favicon\.svg"/);
    expect(html).toMatch(/<link rel="apple-touch-icon"[^>]+href="\/apple-touch-icon\.png"/);

    const icon = path.join(ROOT, "public", "apple-touch-icon.png");
    expect(existsSync(icon)).toBe(true);
    const bytes = readFileSync(icon);
    expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    // The PNG IHDR carries width and height as big-endian uint32 at bytes 16..24.
    expect(bytes.readUInt32BE(16)).toBe(180);
    expect(bytes.readUInt32BE(20)).toBe(180);
  });

  it("serves the declared icons from the built site", () => {
    expect(existsSync(path.join(ROOT, "public", "favicon.svg"))).toBe(true);
    expect(existsSync(path.join(ROOT, "public", "og-image.png"))).toBe(true);
    const og = readFileSync(path.join(ROOT, "public", "og-image.png"));
    expect(og.readUInt32BE(16)).toBe(1200);
    expect(og.readUInt32BE(20)).toBe(630);
  });
});

describe("pre-launch: images", () => {
  it("leaves remote photos alone and keeps the local width ladder", () => {
    const remote = "https://images.unsplash.com/photo-1?auto=format&w=1400&q=80";
    expect(imageVariant(remote, 480, "avif")).toBe(remote);
    expect(imageSrcSet(remote, "avif")).toBeUndefined();
    expect(imageVariant("/generated/dial-three.jpg", 832, "avif")).toBe("/generated/dial-three-832.avif");
  });
});

describe("pre-launch: contact details", () => {
  it("publishes five boutiques in one order with a usable address and phone", () => {
    expect(boutiques.map((house) => house.city)).toEqual(["Geneva", "Paris", "London", "New York", "Tokyo"]);
    for (const house of boutiques) {
      expect(house.address, house.id).toMatch(/\d/);
      expect(house.postal.postalCode, house.id).toMatch(/^[A-Z0-9 -]{3,10}$/);
      expect(house.phone, house.id).toMatch(/^\+[0-9][0-9 ]{6,}$/);
      expect(house.hours, house.id).toMatch(/\d{2}:\d{2}–\d{2}:\d{2}/);
    }
  });

  it("prints the same address and phone in the no-JS fallback as in the data", () => {
    const html = readFileSync(path.join(ROOT, "index.html"), "utf8");
    const geneva = boutiques[0];
    expect(html).toContain(`tel:${geneva.phone.replace(/ /g, "")}`);
    expect(html).toContain(`${geneva.city} — ${geneva.address}`);
    for (const house of boutiques) expect(html, house.id).toContain(`${house.city} — ${house.address}`);
  });
});

describe("pre-launch: the consent banner never covers the hero", () => {
  const css = readFileSync(path.join(ROOT, "src/index.css"), "utf8");

  it("reserves the banner's published height under the photographic hero", () => {
    const rules = css.match(/\.cinema-hero\s*\{[^}]*\}/g) ?? [];
    expect(rules.some((rule) => /var\(--consent-h/.test(rule))).toBe(true);
  });

  it("closes the banner's own height below the lead copy", () => {
    const banner = readFileSync(path.join(ROOT, "src/components/layout/CookieBanner.tsx"), "utf8");
    expect(banner).toMatch(/--consent-h/);
  });
});

describe("pre-launch: the 3D stage survives a software rasteriser", () => {
  it("recognises SwiftShader and llvmpipe, and leaves a real GPU alone", async () => {
    const { isSoftwareRenderer } = await import("../src/lib/watch-studio");
    const fake = (name: string) =>
      ({
        getContext: () => ({
          RENDERER: 1,
          getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 2 }),
          getParameter: () => name,
        }),
      }) as never;
    expect(isSoftwareRenderer(fake("Google SwiftShader"))).toBe(true);
    expect(isSoftwareRenderer(fake("llvmpipe (LLVM 15.0.7, 256 bits)"))).toBe(true);
    expect(isSoftwareRenderer(fake("Apple M3 Pro"))).toBe(false);
  });
});
describe("pre-launch: the Watches menu survives the hover-then-click gesture", () => {
  it("keeps the panel open for the click that follows a hover-open", async () => {
    const { nextMegaOpen } = await import("../src/lib/nav-menu");
    // pointer entered first, so the menu is already open: the click must not shut it
    expect(nextMegaOpen(true, true)).toBe(true);
    // a click with no hover (keyboard, or a second deliberate click) toggles
    expect(nextMegaOpen(false, false)).toBe(true);
    expect(nextMegaOpen(true, false)).toBe(false);
  });

  it("routes every click on the Watches trigger through that decision", () => {
    const navbar = readFileSync(path.join(ROOT, "src/components/layout/Navbar.tsx"), "utf8");
    expect(navbar).toMatch(/const hoverOpened = megaHoverOpened\.current;/);
    expect(navbar).toMatch(/nextMegaOpen\(open, hoverOpened\)/);
    expect(navbar).toMatch(/megaHoverOpened\.current = true/);
    expect(navbar).not.toMatch(/onClick=\{\(\) => setMega\(\(open\) => !open\)\}/);
  });
});
describe("pre-launch: Home and End are jumps, not animations", () => {
  it("maps the keys to an instant jump and leaves text fields alone", async () => {
    const { keyJumpTarget } = await import("../src/lib/scroll-keys");
    expect(keyJumpTarget("Home", false)).toBe(0);
    expect(keyJumpTarget("End", false)).toBe("end");
    expect(keyJumpTarget("Home", true)).toBeNull();
    expect(keyJumpTarget("End", true)).toBeNull();
    expect(keyJumpTarget("ArrowDown", false)).toBeNull();
  });

  it("drives the smooth-scroll loop straight to the target", () => {
    const source = readFileSync(path.join(ROOT, "src/lib/scroll-story.ts"), "utf8");
    expect(source).toMatch(/immediate: true/);
    expect(source).toMatch(/addEventListener\("keydown", onKey\)/);
    expect(source).toMatch(/removeEventListener\("keydown", onKey\)/);
  });
});
describe("pre-launch: the bar never parks out of reach", () => {
  it("tucks away only on the way down, past the hero, with the menu shut", async () => {
    const { navHidesOnScroll } = await import("../src/lib/nav-menu");
    expect(navHidesOnScroll(600, 500, false)).toBe(true);
    expect(navHidesOnScroll(120, 60, false)).toBe(false);
    expect(navHidesOnScroll(600, 700, false)).toBe(false);
    expect(navHidesOnScroll(600, 500, true)).toBe(false);
  });

  it("brings the bar back when the page stops and when it takes focus", () => {
    const navbar = readFileSync(path.join(ROOT, "src/components/layout/Navbar.tsx"), "utf8");
    expect(navbar).toMatch(/idle = setTimeout\(\(\) => setHidden\(false\), 420\)/);
    expect(navbar).toMatch(/onFocus=\{\(\) => setHidden\(false\)\}/);
  });
});
