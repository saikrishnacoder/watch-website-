/**
 * The site's public origin — one constant for canonical, og:url, og:image,
 * twitter:image, sitemap.xml and robots.txt.
 *
 * Set `VITE_SITE_URL` (the Vite equivalent of NEXT_PUBLIC_SITE_URL) in `.env`,
 * `.env.production` or on the host. The fallback is used when it is unset.
 */

type MaybeEnv = { env?: Record<string, string | undefined> };

const browserEnv = (import.meta as ImportMeta & MaybeEnv).env ?? {};
const processEnv =
  typeof process !== "undefined" ? ((process as unknown as MaybeEnv).env ?? {}) : {};

export const FALLBACK_SITE_URL = "https://horloge.watch";

export const SITE_URL = (browserEnv.VITE_SITE_URL ?? processEnv.VITE_SITE_URL ?? "")
  .trim()
  .replace(/\/+$/, "") || FALLBACK_SITE_URL;
