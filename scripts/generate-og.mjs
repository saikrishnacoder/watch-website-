/**
 * Renders public/og-image.png — the 1200x630 social card used by every page's
 * og:image and twitter:image. Called by the Vite build (see vite.config.ts);
 * can also be run alone: `node scripts/generate-og.mjs`
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const WIDTH = 1200;
const HEIGHT = 630;

const INK = "#070605";
const IVORY = "#f4efe6";
const GOLD = "#c9a86c";
const BORDEAUX = "#6b1d2a";

const ticks = Array.from({ length: 60 }, (_, i) => {
  const angle = (i / 60) * Math.PI * 2;
  const major = i % 5 === 0;
  const outer = 196;
  const inner = major ? 172 : 184;
  const x1 = 1004 + Math.sin(angle) * inner;
  const y1 = 315 - Math.cos(angle) * inner;
  const x2 = 1004 + Math.sin(angle) * outer;
  const y2 = 315 - Math.cos(angle) * outer;
  return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${
    major ? IVORY : "rgba(244,239,230,0.42)"
  }" stroke-width="${major ? 2.4 : 1.2}" stroke-linecap="round" />`;
}).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <radialGradient id="glow" cx="50%" cy="42%" r="62%">
      <stop offset="0%" stop-color="#1c1815" />
      <stop offset="60%" stop-color="${INK}" />
      <stop offset="100%" stop-color="#040403" />
    </radialGradient>
    <radialGradient id="dial" cx="38%" cy="30%" r="78%">
      <stop offset="0%" stop-color="#1a1714" />
      <stop offset="100%" stop-color="#0a0908" />
    </radialGradient>
    <linearGradient id="meridian" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stop-color="${GOLD}" stop-opacity="0" />
      <stop offset="35%" stop-color="${GOLD}" stop-opacity="0.9" />
      <stop offset="100%" stop-color="#f2e2b8" stop-opacity="1" />
    </linearGradient>
  </defs>

  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)" />

  <!-- dial -->
  <circle cx="1004" cy="315" r="238" fill="url(#dial)" stroke="${GOLD}" stroke-opacity="0.28" stroke-width="1.5" />
  <circle cx="1004" cy="315" r="212" fill="none" stroke="${GOLD}" stroke-opacity="0.16" stroke-width="1" />
  ${ticks}
  <line x1="1004" y1="315" x2="1004" y2="119" stroke="url(#meridian)" stroke-width="3.5" stroke-linecap="round" />
  <circle cx="1004" cy="315" r="7" fill="${GOLD}" />
  <line x1="1004" y1="315" x2="1146" y2="360" stroke="${IVORY}" stroke-opacity="0.82" stroke-width="3" stroke-linecap="round" />
  <line x1="1004" y1="315" x2="916" y2="178" stroke="${IVORY}" stroke-opacity="0.6" stroke-width="2.2" stroke-linecap="round" />
  <circle cx="1004" cy="119" r="4" fill="${GOLD}" />

  <!-- type block -->
  <text x="88" y="150" font-family="sans-serif" font-size="17" letter-spacing="7" fill="${GOLD}">MAISON HORLOGE · GENÈVE</text>

  <text x="84" y="288" font-family="serif" font-size="96" letter-spacing="16" fill="${IVORY}">HORLOGE</text>

  <line x1="90" y1="330" x2="230" y2="330" stroke="${GOLD}" stroke-width="2" />
  <line x1="246" y1="330" x2="262" y2="330" stroke="${BORDEAUX}" stroke-width="2" />

  <text x="88" y="392" font-family="serif" font-size="36" fill="${IVORY}" fill-opacity="0.92">Tempus compositum</text>

  <text x="88" y="470" font-family="sans-serif" font-size="20" letter-spacing="1.5" fill="${IVORY}" fill-opacity="0.62">Independent watchmaking since 1924</text>
  <text x="88" y="512" font-family="sans-serif" font-size="20" letter-spacing="1.5" fill="${IVORY}" fill-opacity="0.62">Five lines. One meridian.</text>

  <text x="88" y="576" font-family="sans-serif" font-size="16" letter-spacing="4" fill="${GOLD}" fill-opacity="0.85">HORLOGE.WATCH</text>
</svg>`;

export async function generateOgImage() {
  const root = path.resolve(import.meta.dirname, "..");
  const outDir = path.join(root, "public");
  await mkdir(outDir, { recursive: true });
  const outFile = path.join(outDir, "og-image.png");

  const buffer = await sharp(Buffer.from(svg))
    .resize(WIDTH, HEIGHT)
    .png({ compressionLevel: 9 })
    .toBuffer();

  // Guard: the card is only useful if it is exactly 1200x630.
  const meta = await sharp(buffer).metadata();
  if (meta.width !== WIDTH || meta.height !== HEIGHT) {
    throw new Error(`og-image is ${meta.width}x${meta.height}, expected ${WIDTH}x${HEIGHT}`);
  }

  await writeFile(outFile, buffer);
  console.log(`[seo] og-image.png ${meta.width}x${meta.height}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await generateOgImage();
}
