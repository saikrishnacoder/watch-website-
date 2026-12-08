/**
 * Writes public/rss.xml from the same journal data the app renders
 * (src/data), so the feed can never drift from the articles.
 *
 * Called by the Vite build (see vite.config.ts); can also be run alone:
 *   VITE_SITE_URL=https://horloge.watch node scripts/generate-rss.mjs
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

function escapeXml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

async function bundleModule(root, entry) {
  const bundle = await build({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
    logLevel: "silent",
  });
  const code = bundle.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
}

export async function generateRss() {
  const root = path.resolve(import.meta.dirname, "..");
  const { SITE_URL } = await bundleModule(root, "src/config/seo.ts");
  const { journal } = await bundleModule(root, "src/data/index.ts");

  if (!SITE_URL) throw new Error("SITE_URL did not resolve from src/config/seo.ts");
  if (!journal?.length) throw new Error("journal did not resolve from src/data");

  const channelUrl = `${SITE_URL}/journal`;
  const buildDate = (journal[0]?.publishedDate ?? new Date()).toUTCString();

  const items = journal
    .map((post) => {
      const url = `${SITE_URL}/journal/${post.slug}`;
      const pubDate = post.publishedDate.toUTCString();
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${pubDate}</pubDate>
      <category>${escapeXml(post.category)}</category>
      <dc:creator>${escapeXml(post.author.name)}</dc:creator>
      <description>${escapeXml(post.excerpt)}</description>
    </item>`;
    })
    .join("\n");

  const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>HORLOGE — Journal</title>
    <link>${channelUrl}</link>
    <description>Essays from the rue du Rhône: the kiln, the calibre bench and the wrist.</description>
    <language>en</language>
    <lastBuildDate>${buildDate}</lastBuildDate>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;

  await mkdir(path.join(root, "public"), { recursive: true });
  await writeFile(path.join(root, "public/rss.xml"), feed);

  console.log(`[seo] ${journal.length} items in rss.xml for ${SITE_URL}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await generateRss();
}
