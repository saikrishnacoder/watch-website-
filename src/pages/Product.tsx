import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getProduct, relatedProducts, site } from "../config/site";
import { describeDial, galleryFor } from "../data/gallery";
import { ProductCard } from "../components/ui/ProductCard";
import { MagneticButton } from "../components/ui/MagneticButton";
import { WatchFace } from "../components/watch/WatchFace";
import { ProductGallery } from "../components/watch/ProductGallery";
import { useCabinet } from "../context/CabinetContext";
import { NotFound } from "./NotFound";

export function Product() {
  const { slug = "" } = useParams();
  const product = getProduct(slug);
  const { toggleWish, toggleCompare, wished, compared, remember, recent } = useCabinet();
  const [wrist, setWrist] = useState(170);
  const [sticky, setSticky] = useState(false);

  useEffect(() => {
    if (product) remember(product.slug);
  }, [product, remember]);

  useEffect(() => {
    const onScroll = () => setSticky(window.scrollY > 520);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!product) return <NotFound />;

  const recentWatches = recent
    .filter((item) => item !== product.slug)
    .map((item) => getProduct(item))
    .filter(Boolean);

  const calibre = /^H-\d+/.exec(product.movement)?.[0] ?? "the calibre";
  const line = relatedProducts(product.slug, 3);
  const views = galleryFor(product.name, product.reference);
  const requestHref = `/boutique?watch=${product.slug}`;

  const specs: [string, string][] = [
    ["Case size", `${product.diameter} mm`],
    ["Thickness", `${product.thickness} mm`],
    ["Case material", product.material],
    ["Dial", describeDial(product.design)],
    ["Movement", product.movement],
    ["Power reserve", `${product.powerReserve} hours`],
    ["Crystal", product.crystal],
    ["Strap", product.bracelet],
    ["Water resistance", `${product.waterResistance} m`],
    ...(product.complications.length
      ? ([["Complications", product.complications.join(", ")]] as [string, string][])
      : []),
  ];

  return (
    <div className="page pdp-page">
      {sticky && (
        <div className="sticky-buy">
          <span className="sticky-buy-name">
            <strong>{product.name}</strong>
            <span className="sticky-buy-ref">{product.reference}</span>
          </span>
          <span className="sticky-buy-price">Price on request</span>
          <MagneticButton to={requestHref}>Request this watch</MagneticButton>
        </div>
      )}

      <nav className="crumbs pdp-crumbs" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link to="/">Home</Link>
          </li>
          <li>
            <Link to="/collection">Watches</Link>
          </li>
          <li>
            <Link to={`/collection/${product.collectionSlug}`}>{product.collection}</Link>
          </li>
          <li aria-current="page">{product.name}</li>
        </ol>
      </nav>

      <section className="pdp">
        <div className="pdp-visual">
          <ProductGallery
            views={views}
            name={product.name}
            reference={product.reference}
            design={product.design}
          />
        </div>

        <div className="pdp-info">
          <div className="eyebrow">
            {product.reference}
            {product.limited ? " · Atelier edition" : ""}
          </div>
          <h1 className="display">{product.name}</h1>
          <p className="pdp-kicker">{product.tagline}</p>

          <div className="pdp-request">
            <span className="pdp-price">Price on request</span>
            <span className={`pdp-availability is-${product.availability.toLowerCase().replace(/\s+/g, "-")}`}>
              {product.availability}
            </span>
          </div>

          <p className="lede">{product.description}</p>

          <div className="pdp-facts">
            <span>{product.diameter} mm</span>
            <span>{product.material}</span>
            <span>{product.movementType}</span>
            <span>{product.waterResistance} m</span>
          </div>

          <div className="hero-actions pdp-cta">
            <MagneticButton to={requestHref}>Request this watch</MagneticButton>
            <button
              type="button"
              className={`btn btn-ghost pdp-save ${wished(product.slug) ? "is-on" : ""}`}
              aria-pressed={wished(product.slug)}
              onClick={() => toggleWish(product.slug)}
            >
              {wished(product.slug) ? "In your cabinet" : "Save to cabinet"}
            </button>
          </div>
          <p className="pdp-note">
            A boutique will confirm the price, the metal and the delivery window for{" "}
            {product.reference} with you directly.
          </p>

          <div className="pdp-tools">
            <button
              type="button"
              className={compared(product.slug) ? "is-on" : ""}
              aria-pressed={compared(product.slug)}
              onClick={() => toggleCompare(product.slug)}
            >
              {compared(product.slug) ? "Added to compare" : "Compare"}
            </button>
            <Link className="pdp-tool-link" to={`/collection/${product.collectionSlug}`}>
              The {product.collection} line
            </Link>
          </div>

          <div className="pdp-story">
            <h2 className="eyebrow">The story</h2>
            <p>{product.story}</p>
          </div>

          <section className="pdp-specs" aria-labelledby="specs-heading">
            <h2 id="specs-heading" className="eyebrow">
              Specifications
            </h2>
            <dl className="spec-table">
              {specs.map(([label, value]) => (
                <div className="spec-row" key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </section>

      <section className="section tryon-section">
        <div className="tryon">
          <div className="wrist" style={{ ["--wrist-scale" as string]: String(0.7 + (wrist - 150) / 250) }}>
            <div className="wrist-band" />
            <WatchFace {...product.design} brand={site.brand.name} size={200} />
          </div>
          <div>
            <div className="eyebrow">On the wrist</div>
            <h2 className="display" style={{ fontSize: "clamp(32px, 4vw, 52px)", marginBottom: 16 }}>
              How {product.name} wears.
            </h2>
            <p className="lede">
              {product.diameter} mm across, {product.thickness} mm thick. Set your wrist and see the
              proportion before you ask for a viewing.
            </p>
            <label className="finder-label">
              Wrist circumference · {wrist} mm
              <input
                type="range"
                min={140}
                max={210}
                value={wrist}
                onChange={(event) => setWrist(Number(event.target.value))}
              />
            </label>
          </div>
        </div>
      </section>

      <section className="related pdp-related">
        <div className="section-head">
          <div>
            <h2 className="display">Continue the line</h2>
            <p>
              Three pieces sharing the {calibre} calibre
              {product.complications.length ? ` and the ${product.complications[0].toLowerCase()} complication` : ""}.
            </p>
          </div>
          <Link className="section-link" to={`/collection/${product.collectionSlug}`}>
            {product.collection}
          </Link>
        </div>
        <div className="product-grid">
          {line.map((item, index) => (
            <ProductCard key={item.slug} product={item} index={index} />
          ))}
        </div>
      </section>

      {recentWatches.length > 0 && (
        <section className="related">
          <div className="section-head">
            <h2 className="display">Recently viewed</h2>
          </div>
          <div className="product-grid">
            {recentWatches.slice(0, 3).map((item, index) => (
              <ProductCard key={item!.slug} product={item!} index={index} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
