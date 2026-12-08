import type { Product } from "../config/types";
import { coreWatches } from "./maison";
import { extraProducts } from "./watches-extra";

export * from "./maison";
export { extraProducts } from "./watches-extra";

/**
 * Every watch the maison makes, in one typed list. The collection printed on
 * cards, product pages and the sitemap is derived from each watch's reference
 * by `watch()` in ./maison, so the two can never disagree.
 */
export const watches: Product[] = [...coreWatches, ...extraProducts];

export const watchBySlug = (slug: string): Product | undefined =>
  watches.find((item) => item.slug === slug);
