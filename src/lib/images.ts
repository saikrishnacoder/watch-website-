/** Width ladder produced by scripts/generate-responsive-images.mjs. */
export const IMAGE_WIDTHS = [320, 480, 640, 832] as const;

/** Intrinsic size of every photo in public/generated. */
export const PHOTO_WIDTH = 832;
export const PHOTO_HEIGHT = 1110;

export type ImageFormat = "avif" | "webp" | "jpg";

function basePath(src: string) {
  return src.replace(/\.(jpe?g|png)$/i, "");
}

/** Photos hosted elsewhere keep their own URL; only local art has the width ladder. */
export function isRemoteImage(src: string) {
  return /^https?:\/\//i.test(src);
}

/** "/generated/dial.jpg" + 480 + "avif" -> "/generated/dial-480.avif" */
export function imageVariant(src: string, width: number, format: ImageFormat) {
  if (isRemoteImage(src)) return src;
  return `${basePath(src)}-${width}.${format}`;
}

/** Full `srcset` string for one format across the width ladder, or undefined for remote photos. */
export function imageSrcSet(src: string, format: ImageFormat) {
  if (isRemoteImage(src)) return undefined;
  return IMAGE_WIDTHS.map((width) => `${imageVariant(src, width, format)} ${width}w`).join(", ");
}
