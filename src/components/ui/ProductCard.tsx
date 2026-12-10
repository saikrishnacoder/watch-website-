import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { formatPrice, site, type Product } from "../../config/site";
import { useCabinet } from "../../context/CabinetContext";
import { Picture } from "./Picture";
import { useMotion } from "../../context/MotionContext";
import { DURATION, EASE_SOFT_TUPLE, SECONDS } from "../../lib/motion";
import { WatchFace } from "../watch/WatchFace";

type ProductCardProps = {
  product: Product;
  index?: number;
  priority?: boolean;
};

export function ProductCard({ product, index = 0, priority = false }: ProductCardProps) {
  const { toggleWish, toggleCompare, wished, compared } = useCabinet();
  const { reduceMotion } = useMotion();
  const photo = product.images[0];

  return (
    <motion.article
      className="product-card watch-card"
      initial={reduceMotion || priority ? false : { opacity: 1, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{
        duration: SECONDS(DURATION.reveal),
        delay: reduceMotion ? 0 : index * 0.06,
        ease: EASE_SOFT_TUPLE,
      }}
      layout={!reduceMotion}
    >
      <div className={`product-visual ${reduceMotion ? "" : "anim-shimmer"}`}>
        {product.badge && <span className="product-badge">{product.badge}</span>}
        <div className="card-tools">
          <button
            className={wished(product.slug) ? "is-on" : ""}
            aria-label={`Save ${product.name} to wishlist`}
            onClick={() => toggleWish(product.slug)}
          >
            ♥
          </button>
          <button
            className={compared(product.slug) ? "is-on" : ""}
            aria-label={`Compare ${product.name}`}
            onClick={() => toggleCompare(product.slug)}
          >
            ⧉
          </button>
        </div>
        <Link to={`/watch/${product.slug}`} className="card-media">
          <Picture
            src={photo}
            alt={`${product.name}, ${product.diameter} mm ${product.material}`}
            className="card-photo"
            sizes="(min-width: 1200px) 30vw, (min-width: 700px) 45vw, 92vw"
            priority={priority}
          />
          <div className="card-watch">
            <WatchFace {...product.design} brand={site.brand.name} size={220} animate={!reduceMotion} />
          </div>
        </Link>
      </div>
      <div className="product-body">
        <div className="product-line">
          {product.collection} · {product.reference}
        </div>
        <h2 className="card-title">
          <Link to={`/watch/${product.slug}`}>{product.name}</Link>
        </h2>
        <p className="card-meta">
          {product.diameter} mm · {product.material}
        </p>
        <div className="product-price">{formatPrice(product.price)}</div>
        <div className="product-actions">
          <Link className="btn btn-ghost" to={`/watch/${product.slug}`}>
            Discover
          </Link>
          <Link className="btn" to={`/boutique?watch=${product.slug}`}>
            Boutique
          </Link>
        </div>
      </div>
    </motion.article>
  );
}
