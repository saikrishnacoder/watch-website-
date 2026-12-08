import { beforeEach, describe, expect, it, vi } from "vitest";
import { jsonLdDocument, metaForPath } from "../src/config/seo";

/**
 * A head-only DOM stand-in, enough for `applyMeta`: elements keep their
 * attributes, the head keeps its children, and `getElementById` sees them.
 */
class FakeElement {
  attributes = new Map<string, string>();
  children: FakeElement[] = [];
  parent: FakeHead | null = null;
  textContent = "";
  id = "";

  constructor(public tagName: string) {}

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
    if (name === "id") this.id = value;
  }

  /** Mirrors the DOM, where `type` is an IDL attribute backed by the attribute. */
  get type() {
    return this.attributes.get("type") ?? "";
  }

  set type(value: string) {
    this.attributes.set("type", value);
  }

  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }

  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter((child) => child !== this);
  }
}

class FakeHead {
  children: FakeElement[] = [];

  appendChild(element: FakeElement) {
    this.children = this.children.filter((child) => child !== element);
    element.parent = this;
    this.children.push(element);
    return element;
  }

  querySelector(selector: string): FakeElement | null {
    const match = selector.match(/^(\w+)\[(\w+)="([^"]+)"\]$/);
    if (!match) return null;
    const [, tag, attribute, value] = match;
    return this.children.find((el) => el.tagName === tag && el.getAttribute(attribute) === value) ?? null;
  }
}

const head = new FakeHead();

vi.stubGlobal("document", {
  head,
  title: "",
  createElement: (tagName: string) => new FakeElement(tagName),
  getElementById: (id: string) => head.children.find((el) => el.id === id) ?? null,
});

const { applyMeta } = await import("../src/lib/seo");

function script() {
  return head.children.find((el) => el.id === "seo-jsonld");
}

describe("JSON-LD injection into the document", () => {
  beforeEach(() => {
    head.children = [];
    document.title = "";
  });

  it("writes the graph the config builds, as a real ld+json script", () => {
    const meta = metaForPath("/watch/horizon-34");
    applyMeta(meta);

    const element = script();
    expect(element).toBeTruthy();
    expect(element!.tagName).toBe("script");
    expect(element!.getAttribute("type")).toBe("application/ld+json");
    expect(JSON.parse(element!.textContent)).toEqual(jsonLdDocument(meta));
  });

  it("reuses the static fallback script instead of adding a second one", () => {
    const fallback = new FakeElement("script");
    fallback.setAttribute("id", "seo-jsonld");
    fallback.setAttribute("type", "application/ld+json");
    fallback.textContent = '{"@context":"https://schema.org","@graph":[]}';
    head.appendChild(fallback);

    applyMeta(metaForPath("/boutique"));

    expect(head.children.filter((el) => el.id === "seo-jsonld")).toHaveLength(1);
    const graph = JSON.parse(script()!.textContent)["@graph"];
    expect(graph.filter((node: { "@type": string }) => node["@type"] === "LocalBusiness")).toHaveLength(5);
  });

  it("navigates between pages without duplicating the script", () => {
    for (const path of ["/", "/boutique", "/journal/column-wheel", "/watch/horizon-34"]) {
      applyMeta(metaForPath(path));
      expect(head.children.filter((el) => el.id === "seo-jsonld"), path).toHaveLength(1);
    }
    const graph = JSON.parse(script()!.textContent)["@graph"];
    expect(graph.some((node: { "@type": string }) => node["@type"] === "Product")).toBe(true);
  });

  it("removes the JSON-LD on the 404 page", () => {
    applyMeta(metaForPath("/boutique"));
    expect(script()).toBeTruthy();

    applyMeta(metaForPath("/this-page-does-not-exist"));
    expect(script()).toBeUndefined();
    expect(document.title).toBe("Page not found");
  });
});
