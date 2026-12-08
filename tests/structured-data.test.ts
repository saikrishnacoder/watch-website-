import { describe, expect, it } from "vitest";
import {
  SITE_URL,
  jsonLdDocument,
  metaForPath,
  sitemapRoutes,
  absoluteUrl,
  type PageMeta,
} from "../src/config/seo";
import { boutiques } from "../src/data/boutiques";
import { journal } from "../src/data";

type Node = Record<string, any>;

const SCHEMA_DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2})?)?$/;
const TIME_24H = /^([01]\d|2[0-3]):[0-5]\d$/;
const TELEPHONE = /^\+\d[\d -]{7,18}$/;

function documentFor(path: string): Node {
  const meta: PageMeta = metaForPath(path);
  const doc = jsonLdDocument(meta);
  expect(doc, `${path} has no JSON-LD`).toBeTruthy();
  return doc as Node;
}

function graphFor(path: string): Node[] {
  const doc = documentFor(path);
  return doc["@graph"] as Node[];
}

function byType(nodes: Node[], type: string): Node[] {
  return nodes.filter((node) => {
    const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
    return types.includes(type);
  });
}

function referenceIds(nodes: Node[]): Map<string, Node> {
  return new Map(nodes.filter((node) => node["@id"]).map((node) => [node["@id"], node]));
}

/** Follows every `{ "@id": ... }` reference and fails on a dangling one. */
function assertReferencesResolve(nodes: Node[], path: string) {
  const ids = referenceIds(nodes);
  const walk = (value: unknown, trail: string) => {
    if (Array.isArray(value)) return value.forEach((entry, index) => walk(entry, `${trail}[${index}]`));
    if (!value || typeof value !== "object") return;
    const object = value as Node;
    const keys = Object.keys(object);
    if (keys.length === 1 && typeof object["@id"] === "string") {
      expect(ids.has(object["@id"]), `${path}: ${trail} → ${object["@id"]} is not in the graph`).toBe(true);
      return;
    }
    for (const [key, child] of Object.entries(object)) walk(child, `${trail}.${key}`);
  };
  nodes.forEach((node, index) => walk(node, `graph[${index}]`));
}

/** Every absolute URL in the graph must be https on the site's own origin. */
function assertAbsoluteUrls(nodes: Node[], path: string) {
  const visit = (value: unknown, trail: string) => {
    if (Array.isArray(value)) return value.forEach((entry, index) => visit(entry, `${trail}[${index}]`));
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value as Node)) {
      if (typeof child === "string" && (key === "url" || key === "item" || key === "contentUrl" || key === "@id")) {
        expect(child.startsWith("https://"), `${path}: ${trail}.${key} is not https (${child})`).toBe(true);
        expect(child.startsWith(SITE_URL), `${path}: ${trail}.${key} is off-origin (${child})`).toBe(true);
      }
      visit(child, `${trail}.${key}`);
    }
  };
  nodes.forEach((node, index) => visit(node, `graph[${index}]`));
}

describe("JSON-LD document", () => {
  it("wraps every page in one @graph with the schema.org context", () => {
    const doc = documentFor("/watch/horizon-34");
    expect(doc["@context"]).toBe("https://schema.org");
    expect(Array.isArray(doc["@graph"])).toBe(true);
    expect((doc["@graph"] as Node[]).length).toBeGreaterThan(3);
  });

  it("is absent on the noindex 404 page but kept on hidden utility routes", () => {
    expect(metaForPath("/this-page-does-not-exist").noindex).toBe(true);
    expect(jsonLdDocument(metaForPath("/this-page-does-not-exist"))).toBeUndefined();
    for (const path of ["/compare", "/wishlist", "/find"]) {
      expect(metaForPath(path).noindex, path).toBe(true);
      expect(sitemapRoutes().some((route) => route.path === path), path).toBe(false);
      expect(byType(graphFor(path), "WebPage").length, path).toBe(1);
    }
  });

  it("gives every indexable sitemap route its own resolvable graph", () => {
    for (const route of sitemapRoutes()) {
      const nodes = graphFor(route.path);
      expect(byType(nodes, "Organization").length, `${route.path} organization`).toBe(1);
      expect(byType(nodes, "WebSite").length, `${route.path} website`).toBe(1);
      expect(byType(nodes, "WebPage").length, `${route.path} webpage`).toBe(1);
      assertReferencesResolve(nodes, route.path);
      assertAbsoluteUrls(nodes, route.path);
    }
    expect(sitemapRoutes().length).toBe(51);
  });

  it("never leaks the old placeholder origin", () => {
    for (const route of sitemapRoutes()) {
      expect(JSON.stringify(documentFor(route.path))).not.toContain("horloge.example");
    }
  });
});

describe("Organization", () => {
  const nodes = graphFor("/");
  const org = byType(nodes, "Organization")[0];

  it("states the founding date as 1924", () => {
    expect(org).toBeTruthy();
    expect(org.name).toBe("HORLOGE");
    expect(org.foundingDate).toBe("1924");
    expect(org.foundingLocation["@type"]).toBe("Place");
  });

  it("carries the properties schema.org requires plus a logo image", () => {
    const logo = referenceIds(nodes).get(org.logo["@id"])!;
    expect(org.url).toBe(`${SITE_URL}/`);
    expect(ISO_DATE.test(org.foundingDate) || /^\d{4}$/.test(org.foundingDate)).toBe(true);
    expect(logo["@type"]).toBe("ImageObject");
    expect(logo.url.startsWith("https://")).toBe(true);
    expect(logo.width).toBeGreaterThanOrEqual(112);
    expect(org.address["@type"]).toBe("PostalAddress");
    expect(org.address.addressLocality).toBe("Geneva");
  });

  it("appears on every page, not only the home page", () => {
    for (const path of ["/boutique", "/journal", "/watch/horizon-34", "/maison"]) {
      expect(byType(graphFor(path), "Organization").length, path).toBe(1);
    }
  });
});

describe("LocalBusiness", () => {
  const nodes = graphFor("/boutique");
  const businesses = byType(nodes, "LocalBusiness");

  it("lists all five boutiques, once each", () => {
    expect(businesses).toHaveLength(5);
    expect(new Set(businesses.map((node) => node["@id"])).size).toBe(5);
    expect(businesses.map((node) => node.name)).toEqual(
      boutiques.map((house) => `HORLOGE ${house.city}`),
    );
  });

  it("gives each a PostalAddress, telephone and opening hours", () => {
    businesses.forEach((node, index) => {
      const house = boutiques[index];
      expect(node.address["@type"]).toBe("PostalAddress");
      expect(node.address.streetAddress).toBe(house.postal.street);
      expect(node.address.addressLocality).toBe(house.postal.locality);
      expect(node.address.postalCode).toBe(house.postal.postalCode);
      expect(node.address.addressCountry).toMatch(/^[A-Z]{2}$/);
      expect(node.telephone).toMatch(TELEPHONE);
      expect(node.telephone).toBe(house.phone);
      expect(node.parentOrganization["@id"]).toBe(`${SITE_URL}/#organization`);
      expect(node.priceRange).toMatch(/^\$+$/);
    });
  });

  it("writes opening hours as schema.org days with 24-hour times", () => {
    businesses.forEach((node) => {
      expect(node.openingHoursSpecification.length).toBeGreaterThan(0);
      for (const spec of node.openingHoursSpecification) {
        expect(spec["@type"]).toBe("OpeningHoursSpecification");
        expect(spec.dayOfWeek.length).toBeGreaterThan(0);
        for (const day of spec.dayOfWeek) expect(SCHEMA_DAYS).toContain(day);
        expect(spec.opens).toMatch(TIME_24H);
        expect(spec.closes).toMatch(TIME_24H);
        expect(spec.opens < spec.closes).toBe(true);
      }
    });
  });

  it("keeps the printed opening hours in step with the structured ones", () => {
    boutiques.forEach((house) => {
      expect(house.hours).toContain(house.openingHours.opens);
      expect(house.hours).toContain(house.openingHours.closes);
      expect(house.hours).toMatch(`${house.openingHours.opens}–${house.openingHours.closes}`);
      const firstLabel = house.hours.slice(0, 3);
      expect(house.openingHours.days.map((day) => day.slice(0, 3))).toContain(firstLabel);
      expect(house.openingHours.days.length).toBeLessThan(7);
    });
  });

  it("keeps the printed address in step with the structured one", () => {
    boutiques.forEach((house) => {
      expect(house.address).toContain(house.postal.street);
      for (const value of Object.values(house.postal)) expect(value).toBeTruthy();
      expect(house.postal.countryCode).toMatch(/^[A-Z]{2}$/);
      expect(house.address).toContain(
        house.id === "tokyo" ? "Chuo-ku" : house.postal.postalCode,
      );
    });
  });

  it("is only claimed on the boutique page", () => {
    expect(byType(graphFor("/"), "LocalBusiness")).toHaveLength(0);
    expect(byType(graphFor("/journal"), "LocalBusiness")).toHaveLength(0);
  });
});

describe("BreadcrumbList", () => {
  const inner = sitemapRoutes().filter((route) => route.path !== "/");

  it("is present on every inner page and never on the home page", () => {
    expect(byType(graphFor("/"), "BreadcrumbList")).toHaveLength(0);
    for (const route of inner) {
      expect(byType(graphFor(route.path), "BreadcrumbList").length, route.path).toBe(1);
    }
  });

  it("numbers its items 1..n, starts at home and ends at the page", () => {
    for (const route of inner) {
      const list = byType(graphFor(route.path), "BreadcrumbList")[0];
      const items = list.itemListElement;
      expect(items[0].position).toBe(1);
      items.forEach((item: Node, index: number) => {
        expect(item["@type"]).toBe("ListItem");
        expect(item.position).toBe(index + 1);
        expect(typeof item.name).toBe("string");
        expect(item.name.length).toBeGreaterThan(0);
        expect(item.item.startsWith(SITE_URL)).toBe(true);
      });
      expect(items[0].item).toBe(`${SITE_URL}/`);
      expect(items[items.length - 1].item).toBe(absoluteUrl(route.path));
    }
  });

  it("keeps the product trail's collection and title distinct", () => {
    const items = byType(graphFor("/watch/horizon-34"), "BreadcrumbList")[0].itemListElement;
    expect(items.map((item: Node) => item.name)).toEqual(["Home", "Watches", "Imperial", "Horizon 34"]);
    expect(new Set(items.map((item: Node) => item.item)).size).toBe(items.length);
  });

  it("matches the trail to the page title on a Journal post", () => {
    const article = journal.find((item) => item.slug === "column-wheel")!;
    const items = byType(graphFor("/journal/column-wheel"), "BreadcrumbList")[0].itemListElement;
    expect(items.map((item: Node) => item.item)).toEqual([
      `${SITE_URL}/`,
      `${SITE_URL}/journal`,
      `${SITE_URL}/journal/column-wheel`,
    ]);
    expect(items[2].name).toBe(article.title);
  });

  it("points the WebPage at its own breadcrumb", () => {
    const nodes = graphFor("/maison");
    const webpage = byType(nodes, "WebPage")[0];
    const list = byType(nodes, "BreadcrumbList")[0];
    expect(webpage.breadcrumb["@id"]).toBe(list["@id"]);
  });
});

describe("Article", () => {
  it("is emitted once on every Journal post and nowhere else", () => {
    for (const post of journal) {
      expect(byType(graphFor(`/journal/${post.slug}`), "Article").length, post.slug).toBe(1);
    }
    expect(byType(graphFor("/journal"), "Article")).toHaveLength(0);
    expect(byType(graphFor("/watch/horizon-34"), "Article")).toHaveLength(0);
  });

  it("carries the properties Google requires for an Article", () => {
    for (const post of journal) {
      const path = `/journal/${post.slug}`;
      const article = byType(graphFor(path), "Article")[0];
      expect(article.headline).toBe(post.title);
      expect(article.headline.length).toBeLessThanOrEqual(110);
      expect(article.description).toBe(post.excerpt);
      expect(article.image.length).toBeGreaterThan(0);
      expect(article.image[0]["@type"]).toBe("ImageObject");
      expect(article.image[0].width).toBeGreaterThanOrEqual(1200);
      expect(article.image[0].height).toBeGreaterThanOrEqual(630);
      expect(article.datePublished).toMatch(ISO_DATE);
      expect(article.dateModified).toMatch(ISO_DATE);
      expect(article.dateModified >= article.datePublished).toBe(true);
      expect(article.articleSection).toBe(post.category);
      expect(article.inLanguage).toBe("en");
      expect(article.mainEntityOfPage["@id"]).toBe(`${absoluteUrl(path)}#webpage`);
    }
  });

  it("names an author and a publisher that resolve to the maison", () => {
    const nodes = graphFor("/journal/column-wheel");
    const article = byType(nodes, "Article")[0];
    const org = byType(nodes, "Organization")[0];
    expect(article.author["@id"]).toBe(org["@id"]);
    expect(article.publisher["@id"]).toBe(org["@id"]);
    const logo = referenceIds(nodes).get(org.logo["@id"])!;
    expect(logo.url.startsWith("https://")).toBe(true);
    expect(logo.width).toBeGreaterThanOrEqual(112);
  });

  it("dates each post from its ISO source, not its printed date", () => {
    for (const post of journal) {
      const article = byType(graphFor(`/journal/${post.slug}`), "Article")[0];
      expect(article.datePublished).toBe(post.published);
    }
  });
});

describe("Product", () => {
  const nodes = graphFor("/watch/horizon-34");
  const product = byType(nodes, "Product")[0];

  it("describes the watch with name, brand, sku and images", () => {
    expect(product).toBeTruthy();
    expect(product.name).toContain("Horizon 34");
    expect(product.brand.name).toBe("HORLOGE");
    expect(product.sku).toBe("H.12.34.RG");
    expect(product.image.length).toBeGreaterThanOrEqual(3);
    for (const src of product.image) expect(src.startsWith(`${SITE_URL}/`)).toBe(true);
    expect(product.additionalProperty.length).toBeGreaterThanOrEqual(5);
  });

  it("offers no price, as the maison requests", () => {
    expect(product.offers).toBeUndefined();
    expect(JSON.stringify(product)).not.toContain("price");
  });
});

describe("one page per type", () => {
  const samples = ["/", "/boutique", "/watch/horizon-34", "/journal/column-wheel"];

  it("passes the schema.org structural rules on each sample page", () => {
    for (const path of samples) {
      const nodes = graphFor(path);
      assertReferencesResolve(nodes, path);
      assertAbsoluteUrls(nodes, path);
      for (const node of nodes) {
        expect(typeof node["@type"], `${path} node without @type`).toBe("string");
        expect(node["@type"]).not.toBe("Thing");
      }
    }
  });
});
