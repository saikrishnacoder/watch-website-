/**
 * Writes public/sitemap.xml and public/robots.txt from the same route data the
 * app uses (src/config/seo.ts), so the two can never drift apart.
 *
 * Called by the Vite build (see vite.config.ts); can also be run alone:
 *   VITE_SITE_URL=https://horloge.watch node scripts/generate-sitemap.mjs
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

export async function generateSitemap() {
  const root = path.resolve(import.meta.dirname, "..");

  const bundle = await build({
    entryPoints: [path.join(root, "src/config/seo.ts")],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
    logLevel: "silent",
  });

  const code = bundle.outputFiles[0].text;
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  const { SITE_URL, sitemapRoutes } = mod;

  if (!SITE_URL) throw new Error("SITE_URL did not resolve from src/config/seo.ts");

  const today = new Date().toISOString().slice(0, 10);
  const routes = sitemapRoutes();

  const urls = routes
    .map(
      (route) => `  <url>
    <loc>${SITE_URL}${route.path}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`,
    )
    .join("\n");

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  const robots = `# ${SITE_URL}
User-agent: *
Allow: /
Disallow: /compare
Disallow: /wishlist
Disallow: /find

Sitemap: ${SITE_URL}/sitemap.xml
`;

  const outDir = path.join(root, "public");
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, "sitemap.xml"), sitemap);
  await writeFile(path.join(outDir, "robots.txt"), robots);

  console.log(`[seo] ${routes.length} urls in sitemap.xml for ${SITE_URL}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await generateSitemap();
}
