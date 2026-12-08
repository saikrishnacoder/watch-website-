import { expect, it } from "vitest";
import { metaForPath, jsonLdDocument } from "./src/config/seo";

type Node = Record<string, any>;

const samples: [string, string][] = [
  ["/", "Organization"],
  ["/boutique", "LocalBusiness"],
  ["/watch/horizon-34", "BreadcrumbList"],
  ["/journal/column-wheel", "Article"],
];

it("prints one JSON-LD node per page type", () => {
  for (const [route, type] of samples) {
    const doc = jsonLdDocument(metaForPath(route)) as Node;
    const found = (doc["@graph"] as Node[]).filter((node) => node["@type"] === type);
    expect(found.length, `${route} ${type}`).toBeGreaterThan(0);
    console.log(`\n===== ${route} :: ${type} =====\n${JSON.stringify(found[0], null, 2)}`);
  }
});
