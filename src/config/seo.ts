/**
 * Single source of truth for the site's public URL, per-page metadata and
 * structured data.
 *
 * `SITE_URL` comes from `VITE_SITE_URL` (the Vite equivalent of
 * NEXT_PUBLIC_SITE_URL). Set it in `.env` / on the host; everything that
 * needs an absolute URL — canonical, og:url, og:image, twitter:image,
 * JSON-LD, sitemap.xml, robots.txt — reads it from here.
 */

import { collectionLines, journal, products, site } from "./site";
import { boutiques, type Boutique } from "../data/boutiques";
import {
  caseOption,
  compositionLine,
  configPrice,
  dialOption,
  formatMoney,
  type ConfiguratorState,
} from "../data/configurator";
import { SITE_URL } from "./env";

export { SITE_URL };

export const OG_IMAGE_PATH = "/og-image.png";
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_IMAGE_ALT = "HORLOGE — the Geneva maison since 1924, and its gold meridian at 12.";
export const OG_IMAGE_URL = `${SITE_URL}${OG_IMAGE_PATH}`;

export const SITE_NAME = site.brand.name;

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const LOGO_ID = `${SITE_URL}/#logo`;

export function absoluteUrl(path = "/"): string {
  const clean = path.split("?")[0].split("#")[0];
  if (/^https?:\/\//.test(clean)) return clean;
  const withSlash = clean.startsWith("/") ? clean : `/${clean}`;
  return withSlash === "/" ? `${SITE_URL}/` : `${SITE_URL}${withSlash.replace(/\/+$/, "")}`;
}

export type PageMeta = {
  title: string;
  description: string;
  path: string;
  image: string;
  imageAlt: string;
  type: "website" | "article" | "product";
  noindex: boolean;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
};

type PageDraft = Omit<PageMeta, "path" | "image" | "imageAlt" | "type" | "noindex"> &
  Partial<Pick<PageMeta, "type" | "noindex" | "image" | "imageAlt">>;

export type Crumb = { name: string; path: string };

const HOME: Crumb = { name: "Home", path: "/" };

/** What each section is called in a breadcrumb trail. */
const SECTION_LABELS: Record<string, string> = {
  "/collection": "Watches",
  "/finder": "Watch Finder",
  "/find": "Watch Finder",
  "/compare": "Compare",
  "/wishlist": "Wishlist",
  "/journal": "Journal",
  "/services": "Services",
  "/maison": "The Maison",
  "/heritage": "Heritage",
  "/atelier": "The Atelier",
  "/motion": "Motion studies",
  "/compose": "Compose",
  "/boutique": "Boutiques",
  "/privacy": "Privacy & cookies",
};

function page(path: string, draft: PageDraft): PageMeta {
  return {
    path,
    image: draft.image ?? OG_IMAGE_URL,
    imageAlt: draft.imageAlt ?? OG_IMAGE_ALT,
    type: draft.type ?? "website",
    noindex: draft.noindex ?? false,
    title: draft.title,
    description: draft.description,
    jsonLd: draft.jsonLd,
  };
}

function notFound(path: string): PageMeta {
  return page(path, {
    title: "Page not found",
    description: "This hour does not exist in the maison. Browse the HORLOGE collection instead.",
    noindex: true,
  });
}

export function metaForPath(pathname: string): PageMeta {
  const path = pathname.replace(/\/+$/, "") || "/";

  if (path in STATIC_PAGES) {
    return withStructuredData(page(path, STATIC_PAGES[path]), trailFor(path), []);
  }

  const productMatch = path.match(/^\/watch\/([^/]+)$/);
  if (productMatch) {
    const product = products.find((item) => item.slug === productMatch[1]);
    if (!product) return notFound(path);
    const meta = page(path, {
      title: `${product.name} ${product.reference} — ${product.collection} · HORLOGE`,
      description: `${product.tagline} ${product.description}`.slice(0, 158),
      type: "product",
    });
    return withStructuredData(meta, trailFor(path), [productJsonLd(meta, product)]);
  }

  const familyMatch = path.match(/^\/collection\/([^/]+)$/);
  if (familyMatch) {
    const line = collectionLines.find((item) => item.slug === familyMatch[1]);
    if (!line) return notFound(path);
    const meta = page(path, {
      title: `${line.name} — ${line.tagline} · HORLOGE`,
      description: line.description,
    });
    return withStructuredData(meta, trailFor(path), []);
  }

  const articleMatch = path.match(/^\/journal\/([^/]+)$/);
  if (articleMatch) {
    const article = journal.find((item) => item.slug === articleMatch[1]);
    if (!article) return notFound(path);
    const meta = page(path, {
      title: `${article.title} · HORLOGE`,
      description: article.excerpt,
      type: "article",
    });
    return withStructuredData(meta, trailFor(path), [articleJsonLd(meta, article)]);
  }

  return notFound(path);
}

/**
 * A composed watch described in its own metadata, so a shared /compose link
 * previews what was actually configured rather than the generic composer.
 * Such a URL names a one-off object, so it canonicalises to /compose and stays
 * out of the index; /compose itself is still the page search engines see.
 */
export function composeMeta(state: ConfiguratorState): PageMeta {
  const price = formatMoney(configPrice(state));
  const line = compositionLine(state);
  const engraved = state.engraving.trim();
  const meta = page("/compose", {
    title: `${caseOption(state.case).label}, ${dialOption(state.dial).label} dial — ${price} · HORLOGE`,
    description: `Horizon 34 in ${line.toLowerCase()}${engraved ? `, engraved “${engraved}”` : ""}. ${price}, atelier confirmation within two days.`,
    noindex: true,
  });
  return withStructuredData(meta, trailFor("/compose"), []);
}

/** The visible crumb trail for a route, home first, current page last. */
export function trailFor(pathname: string): Crumb[] {  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return [];

  const section = SECTION_LABELS[path];
  if (section) return [HOME, { name: section, path }];

  const productMatch = path.match(/^\/watch\/([^/]+)$/);
  if (productMatch) {
    const product = products.find((item) => item.slug === productMatch[1]);
    if (!product) return [HOME, { name: "Page not found", path }];
    return [
      HOME,
      { name: "Watches", path: "/collection" },
      { name: product.collection, path: `/collection/${product.collectionSlug}` },
      { name: product.name, path },
    ];
  }

  const familyMatch = path.match(/^\/collection\/([^/]+)$/);
  if (familyMatch) {
    const line = collectionLines.find((item) => item.slug === familyMatch[1]);
    if (!line) return [HOME, { name: "Page not found", path }];
    return [HOME, { name: "Watches", path: "/collection" }, { name: line.name, path }];
  }

  const articleMatch = path.match(/^\/journal\/([^/]+)$/);
  if (articleMatch) {
    const article = journal.find((item) => item.slug === articleMatch[1]);
    if (!article) return [HOME, { name: "Page not found", path }];
    return [HOME, { name: "Journal", path: "/journal" }, { name: article.title, path }];
  }

  return [HOME, { name: "Page not found", path }];
}

/* ------------------------------------------------------------------ */
/* schema.org nodes                                                    */
/* ------------------------------------------------------------------ */

function logoNode() {
  return {
    "@type": "ImageObject",
    "@id": LOGO_ID,
    url: OG_IMAGE_URL,
    contentUrl: OG_IMAGE_URL,
    width: OG_IMAGE_WIDTH,
    height: OG_IMAGE_HEIGHT,
    caption: `${site.brand.name} — ${site.brand.motto}`,
  };
}

function postalAddress(house: Boutique) {
  return {
    "@type": "PostalAddress",
    streetAddress: house.postal.street,
    addressLocality: house.postal.locality,
    ...(house.postal.region ? { addressRegion: house.postal.region } : {}),
    postalCode: house.postal.postalCode,
    addressCountry: house.postal.countryCode,
  };
}

function organisationNode() {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: site.brand.name,
    alternateName: "Maison Horloge",
    url: `${SITE_URL}/`,
    logo: { "@id": LOGO_ID },
    image: { "@id": LOGO_ID },
    foundingDate: String(site.brand.founded),
    foundingLocation: { "@type": "Place", name: `${site.brand.city}, Switzerland` },
    description: site.brand.description,
    slogan: site.brand.mottoEn,
    address: postalAddress(boutiques[0]),
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      telephone: boutiques[0].phone,
      availableLanguage: ["en", "fr"],
    },
  };
}

function websiteNode() {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: `${SITE_URL}/`,
    name: site.brand.name,
    inLanguage: "en",
    publisher: { "@id": ORGANIZATION_ID },
  };
}

function webpageNode(meta: PageMeta) {
  const url = absoluteUrl(meta.path);
  return {
    "@type": "WebPage",
    "@id": `${url}#webpage`,
    url,
    name: meta.title,
    description: meta.description,
    inLanguage: "en",
    isPartOf: { "@id": WEBSITE_ID },
    about: { "@id": ORGANIZATION_ID },
    primaryImageOfPage: {
      "@type": "ImageObject",
      url: meta.image.startsWith("http") ? meta.image : absoluteUrl(meta.image),
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
    },
  };
}

function breadcrumbNode(meta: PageMeta, trail: Crumb[]) {
  const url = absoluteUrl(meta.path);
  return {
    "@type": "BreadcrumbList",
    "@id": `${url}#breadcrumb`,
    itemListElement: trail.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

function localBusinessNodes(meta: PageMeta) {
  const url = absoluteUrl(meta.path);
  return boutiques.map((house) => ({
    "@type": "LocalBusiness",
    "@id": `${url}#${house.id}`,
    name: `${site.brand.name} ${house.city}`,
    url: `${url}#${house.id}`,
    parentOrganization: { "@id": ORGANIZATION_ID },
    telephone: house.phone,
    address: postalAddress(house),
    openingHoursSpecification: [
      {
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [...house.openingHours.days],
        opens: house.openingHours.opens,
        closes: house.openingHours.closes,
      },
    ],
    priceRange: "$$$$",
  }));
}

function productJsonLd(meta: PageMeta, product: (typeof products)[number]) {
  return {
    "@type": "Product",
    "@id": `${absoluteUrl(meta.path)}#product`,
    name: `${product.name} ${product.reference}`,
    url: absoluteUrl(meta.path),
    description: product.description,
    image: product.images.map((src) => absoluteUrl(src)),
    brand: { "@type": "Brand", name: site.brand.name },
    material: product.material,
    category: `${product.collection} watch`,
    sku: product.reference,
    mpn: product.reference,
    additionalProperty: [
      { "@type": "PropertyValue", name: "Case size", value: `${product.diameter} mm` },
      { "@type": "PropertyValue", name: "Thickness", value: `${product.thickness} mm` },
      { "@type": "PropertyValue", name: "Movement", value: product.movement },
      { "@type": "PropertyValue", name: "Power reserve", value: `${product.powerReserve} hours` },
      { "@type": "PropertyValue", name: "Water resistance", value: `${product.waterResistance} m` },
    ],
  };
}

function articleJsonLd(meta: PageMeta, article: (typeof journal)[number]) {
  const url = absoluteUrl(meta.path);
  const published = article.published ?? new Date(article.date).toISOString().slice(0, 10);
  return {
    "@type": "Article",
    "@id": `${url}#article`,
    url,
    headline: article.title,
    description: article.excerpt,
    image: [
      {
        "@type": "ImageObject",
        url: OG_IMAGE_URL,
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
      },
    ],
    datePublished: published,
    dateModified: published,
    articleSection: article.category,
    inLanguage: "en",
    author: { "@id": ORGANIZATION_ID },
    publisher: { "@id": ORGANIZATION_ID },
    mainEntityOfPage: { "@id": `${url}#webpage` },
  };
}

/**
 * Every page gets the maison graph: Organization, WebSite and WebPage, plus a
 * BreadcrumbList on inner pages and the page's own entity (Product, Article,
 * the five LocalBusiness houses) last.
 */function withStructuredData(meta: PageMeta, trail: Crumb[], extra: Record<string, unknown>[]): PageMeta {
  const nodes: Record<string, unknown>[] = [
    logoNode(),
    organisationNode(),
    websiteNode(),
    webpageNode(meta),
  ];

  if (trail.length) {
    nodes.push(breadcrumbNode(meta, trail));
    const webpage = nodes[3] as Record<string, unknown>;
    webpage.breadcrumb = { "@id": `${absoluteUrl(meta.path)}#breadcrumb` };
  }

  if (meta.path === "/boutique") nodes.push(...localBusinessNodes(meta));

  nodes.push(...extra);

  return { ...meta, jsonLd: nodes };
}

/**
 * The one place a page's structured data is wrapped for the document, so the
 * running site, the sitemap build and the tests all validate the same object.
 */
export function jsonLdDocument(meta: PageMeta): Record<string, unknown> | undefined {
  if (!meta.jsonLd) return undefined;
  const nodes = Array.isArray(meta.jsonLd) ? meta.jsonLd : [meta.jsonLd];
  return { "@context": "https://schema.org", "@graph": nodes };
}

const STATIC_PAGES: Record<string, PageDraft> = {
  "/": {
    title: "HORLOGE — Tempus compositum · Geneva watchmaking since 1924",
    description: site.seo.description,
  },
  "/collection": {
    title: "All watches — five lines, one meridian",
    description:
      "Browse every HORLOGE reference: Heritage, Chronograph, Diver, Imperial and Meridian. Filter by diameter, metal and depth, prices in USD.",
  },
  "/finder": {
    title: "Watch Finder — find your HORLOGE in five questions",
    description:
      "Answer five questions about how you wear a watch and the maison narrows thirty references to the one that suits your wrist.",
  },
  "/find": {
    title: "Watch Finder",
    description:
      "Answer five questions about how you wear a watch and the maison narrows thirty references to the one that suits your wrist.",
    noindex: true,
  },
  "/compare": {
    title: "Compare timepieces",
    description: "Put HORLOGE references side by side: calibre, case, depth rating and price.",
    noindex: true,
  },
  "/wishlist": {
    title: "Wishlist",
    description: "The HORLOGE references you have saved for later.",
    noindex: true,
  },
  "/journal": {
    title: "Journal — notes from the atelier",
    description:
      "Essays from Geneva on the meridian, column wheels, grand feu enamel and wearing gold in the twenty-first century.",
  },
  "/services": {
    title: "Services — care, warranty and registration",
    description:
      "Complete service in five positions, case and bracelet refresh, a five-year international warranty and registration of your reference.",
  },
  "/maison": {
    title: "The maison — Tempus compositum",
    description:
      "Independent Geneva watchmaking since 1924: five lines, one gold meridian at 12, and more than a century of finishing cases by hand.",
  },
  "/heritage": {
    title: "Heritage — over a century in years, 1924 to today",
    description:
      "From a Geneva workshop in 1924 to a full catalogue today: the dates, calibres and decisions that shaped Maison Horloge.",
  },
  "/atelier": {
    title: "The Atelier — inside the calibre",
    description:
      "Regulated in five positions, finished by hand, assembled eight metres from the kiln. A look inside the Geneva workshop.",
  },
  "/motion": {
    title: "Motion studies — the calibre, moving",
    description:
      "An interactive study of the HORLOGE calibre: the escapement, balance and column wheel, set in motion.",
  },
  "/compose": {
    title: "Compose your Horizon 34 — case, dial, markers, strap",
    description:
      "Build a Horizon 34 step by step: four case metals, five dials, four marker sets, four straps and an engraved caseback, priced live.",
  },
  "/boutique": {
    title: "Boutiques — Geneva, Paris, London, New York, Tokyo",
    description:
      "Visit a HORLOGE salon or request a private viewing. Appointments for fittings, servicing and collection viewings.",
  },
  "/privacy": {
    title: "Privacy & cookies",
    description:
      "How Maison Horloge handles personal data, analytics consent and the cookies this site sets. Nothing is tracked before you agree.",
  },
};

export type SitemapRoute = {
  path: string;
  changefreq: "daily" | "weekly" | "monthly" | "yearly";
  priority: string;
};

export function sitemapRoutes(): SitemapRoute[] {
  const routes: SitemapRoute[] = [
    { path: "/", changefreq: "weekly", priority: "1.0" },
    { path: "/collection", changefreq: "weekly", priority: "0.9" },
    { path: "/finder", changefreq: "monthly", priority: "0.7" },
    ...collectionLines.map((line) => ({
      path: `/collection/${line.slug}`,
      changefreq: "weekly" as const,
      priority: "0.8",
    })),
    ...products.map((product) => ({
      path: `/watch/${product.slug}`,
      changefreq: "weekly" as const,
      priority: "0.8",
    })),
    { path: "/maison", changefreq: "monthly", priority: "0.6" },
    { path: "/heritage", changefreq: "monthly", priority: "0.6" },
    { path: "/atelier", changefreq: "monthly", priority: "0.6" },
    { path: "/motion", changefreq: "monthly", priority: "0.5" },
    { path: "/compose", changefreq: "monthly", priority: "0.9" },
    { path: "/journal", changefreq: "weekly", priority: "0.6" },
    ...journal.map((article) => ({
      path: `/journal/${article.slug}`,
      changefreq: "monthly" as const,
      priority: "0.6",
    })),
    { path: "/services", changefreq: "monthly", priority: "0.6" },
    { path: "/boutique", changefreq: "monthly", priority: "0.6" },
    { path: "/privacy", changefreq: "yearly", priority: "0.3" },
  ];

  return routes.filter((route) => !metaForPath(route.path).noindex);
}
