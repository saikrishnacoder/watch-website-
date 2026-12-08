/**
 * Responsive image build for the maison's placeholder photography.
 *
 * Every JPEG in public/generated is re-encoded once into AVIF, WebP and JPEG at
 * a ladder of widths, so `<Picture>` can serve the smallest viable file and
 * modern formats to every viewport. Run with `npm run images`
 * (also runs on every build).
 */
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const SOURCE_DIR = "public/generated";
/** Variants end in a size suffix (e.g. `-640.jpg`); never treat them as sources. */
const VARIANT = /-\d+(?:-\d+)*\.(?:jpe?g|png)$/i;
const WIDTHS = [320, 480, 640, 832];
const FORMATS = [
  { ext: "avif", options: { quality: 52, effort: 5 } },
  { ext: "webp", options: { quality: 76, effort: 5 } },
  { ext: "jpg", options: { quality: 80, mozjpeg: true } },
];

export async function generateResponsiveImages() {
  const files = (await readdir(SOURCE_DIR))
    .filter((file) => /\.(jpe?g|png)$/i.test(file) && !VARIANT.test(file));
  let written = 0;

  await Promise.all(
    files.map(async (file) => {
      const base = path.join(SOURCE_DIR, path.parse(file).name);
      const source = sharp(path.join(SOURCE_DIR, file));
      const meta = await source.metadata();
      const sourceWidth = meta.width ?? 0;

      await Promise.all(
        WIDTHS.filter((width) => width <= sourceWidth).flatMap((width) =>
          FORMATS.map(async ({ ext, options }) => {
            const target = `${base}-${width}.${ext}`;
            await sharp(path.join(SOURCE_DIR, file))
              .resize({ width, withoutEnlargement: true })
              .toFormat(ext === "jpg" ? "jpeg" : ext, options)
              .toFile(target);
            const info = await stat(target);
            written += info.size;
          }),
        ),
      );
    }),
  );

  console.log(`[img] ${files.length} sources -> ${files.length * WIDTHS.length * FORMATS.length} variants, ${Math.round(written / 1024)} kB`);
}

if (process.argv[1] && process.argv[1].endsWith("generate-responsive-images.mjs")) {
  await generateResponsiveImages();
}
