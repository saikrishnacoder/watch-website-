import { imageSrcSet, imageVariant, PHOTO_HEIGHT, PHOTO_WIDTH } from "../../lib/images";

type PictureProps = {
  /** Original JPEG in public/generated, e.g. "/generated/dial-three.jpg". */
  src: string;
  alt: string;
  /** Intrinsic size of the source file; reserves the box so nothing shifts. */
  width?: number;
  height?: number;
  /** Rendered width hint for srcset selection. Defaults to a full-bleed photo. */
  sizes?: string;
  /** Above-the-fold art: eager + high fetch priority, no lazy-load. */
  priority?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onLoad?: () => void;
  onError?: () => void;
};

/**
 * AVIF -> WebP -> JPEG with a width ladder and explicit dimensions.
 * Below-the-fold art is lazy so the first viewport keeps the bandwidth.
 */
export function Picture({
  src,
  alt,
  width = PHOTO_WIDTH,
  height = PHOTO_HEIGHT,
  sizes = "(min-width: 1200px) 50vw, 100vw",
  priority = false,
  className,
  style,
  onLoad,
  onError,
}: PictureProps) {
  const jpg = imageVariant(src, 832, "jpg");
  const avif = imageSrcSet(src, "avif");
  const webp = imageSrcSet(src, "webp");

  return (
    <picture>
      <source type="image/avif" srcSet={avif} sizes={sizes} />
      <source type="image/webp" srcSet={webp} sizes={sizes} />
      <img
        src={jpg}
        srcSet={imageSrcSet(src, "jpg")}
        sizes={sizes}
        alt={alt}
        width={width}
        height={height}
        className={className}
        style={style}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        draggable={false}
        onLoad={onLoad}
        onError={onError}
      />
    </picture>
  );
}
