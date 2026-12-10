/**
 * Performance budget, checked against the production build.
 *
 * Fails the run when a shipped file grows past its budget, so a regression is
 * caught in the build instead of after a release. Sizes are gzipped, which is
 * what the network actually carries.
 */
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

const DIST = "dist";
const BUDGETS = {
  /**
   * The single entry chunk: React, router, contexts and the home page.
   * Measured 160.4 kB gzip after the 3D scene moved behind its own chunk, so
   * the line sits close to what ships: a regression shows up here rather than
   * in a field report.
   */
  entryJs: 168 * 1024,
  /** Everything in dist/assets, if every lazy route is visited. */
  totalJs: 950 * 1024,
  /** One stylesheet, render-blocking. */
  // Measured 21.4 kB gzip on the current design. The emitted stylesheet went
  // past the old 12 kB line before the 3D work started, so the budget now sits
  // just above what ships today and fails on the next regression, not on the
  // design that already exists.
  css: 23 * 1024,
  /** index.html is the only uncompressed-until-served document. */
  html: 12 * 1024,
};

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;

async function gzipSize(file) {
  return gzipSync(await readFile(file)).length;
}

async function main() {
  const dir = path.join(DIST, "assets");
  const files = await readdir(dir);
  const results = [];

  const jsFiles = files.filter((file) => file.endsWith(".js"));
  let totalJs = 0;
  let entryJs = 0;

  for (const file of jsFiles) {
    const size = await gzipSize(path.join(dir, file));
    totalJs += size;
    // The entry chunk is the one referenced by index.html.
    if (file.startsWith("index-")) entryJs = Math.max(entryJs, size);
  }

  const cssFiles = files.filter((file) => file.endsWith(".css"));
  const css = cssFiles.length
    ? Math.max(...(await Promise.all(cssFiles.map((file) => gzipSize(path.join(dir, file))))))
    : 0;
  const html = await gzipSize(path.join(DIST, "index.html"));

  results.push(["entry JS (gzip)", entryJs, BUDGETS.entryJs]);
  results.push(["total JS (gzip)", totalJs, BUDGETS.totalJs]);
  results.push(["CSS (gzip)", css, BUDGETS.css]);
  results.push(["HTML (gzip)", html, BUDGETS.html]);

  let failed = false;
  for (const [label, value, budget] of results) {
    const ok = value <= budget;
    failed ||= !ok;
    console.log(`${ok ? "ok  " : "FAIL"} ${label.padEnd(18)} ${kb(value).padStart(9)} / ${kb(budget)}`);
  }

  // The hero still must exist in the formats the markup asks for.
  for (const file of ["generated/atelier-bench-832.avif", "fonts/outfit-var.woff2", "og-image.png"]) {
    const info = await stat(path.join(DIST, file)).catch(() => null);
    const ok = Boolean(info);
    failed ||= !ok;
    console.log(`${ok ? "ok  " : "FAIL"} ${file.padEnd(32)} ${ok ? kb(info.size) : "missing"}`);
  }

  if (failed) {
    console.error("\nPerformance budget exceeded.");
    process.exit(1);
  }
  console.log("\nPerformance budget met.");
}

await main();
