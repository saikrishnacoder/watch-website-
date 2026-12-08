import { useEffect } from "react";
import {
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  jsonLdDocument,
  metaForPath,
  SITE_NAME,
  absoluteUrl,
  type PageMeta,
} from "../config/seo";

function ensure<T extends Element>(selector: string, create: () => T): T {
  const found = document.head.querySelector<T>(selector);
  if (found) return found;
  const element = create();
  document.head.appendChild(element);
  return element;
}

function setMeta(kind: "name" | "property", key: string, content: string) {
  const element = ensure(`meta[${kind}="${key}"]`, () => {
    const meta = document.createElement("meta");
    meta.setAttribute(kind, key);
    return meta;
  });
  element.setAttribute("content", content);
}

function removeMeta(kind: "name" | "property", key: string) {
  document.head.querySelector(`meta[${kind}="${key}"]`)?.remove();
}

export function applyMeta(meta: PageMeta) {
  const canonical = absoluteUrl(meta.path);
  const image = meta.image.startsWith("http") ? meta.image : absoluteUrl(meta.image);

  document.title = meta.title;

  setMeta("name", "description", meta.description);
  setMeta("name", "robots", meta.noindex ? "noindex, follow" : "index, follow");

  ensure('link[rel="canonical"]', () => {
    const link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    return link;
  }).setAttribute("href", canonical);

  setMeta("property", "og:site_name", SITE_NAME);
  setMeta("property", "og:locale", "en_US");
  setMeta("property", "og:type", meta.type);
  setMeta("property", "og:title", meta.title);
  setMeta("property", "og:description", meta.description);
  setMeta("property", "og:url", canonical);
  setMeta("property", "og:image", image);
  setMeta("property", "og:image:secure_url", image);
  setMeta("property", "og:image:type", "image/png");
  setMeta("property", "og:image:width", String(OG_IMAGE_WIDTH));
  setMeta("property", "og:image:height", String(OG_IMAGE_HEIGHT));
  setMeta("property", "og:image:alt", meta.imageAlt);

  setMeta("name", "twitter:card", "summary_large_image");
  setMeta("name", "twitter:title", meta.title);
  setMeta("name", "twitter:description", meta.description);
  setMeta("name", "twitter:image", image);
  setMeta("name", "twitter:image:alt", meta.imageAlt);

  if (meta.type === "article") {
    setMeta("property", "article:section", "Journal");
  } else {
    removeMeta("property", "article:section");
  }

  const existing = document.getElementById("seo-jsonld");
  const jsonLd = jsonLdDocument(meta);
  if (jsonLd) {
    const script = (existing as HTMLScriptElement | null) ?? document.createElement("script");
    script.id = "seo-jsonld";
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(jsonLd, null, 2);
    if (!existing) document.head.appendChild(script);
  } else {
    existing?.remove();
  }
}

/**
 * Sets title, description, canonical, Open Graph, Twitter and JSON-LD tags
 * for the current route. Re-runs on every path change.
 */
export function useSeo(pathname: string) {
  useEffect(() => {
    applyMeta(metaForPath(pathname));
  }, [pathname]);
}
