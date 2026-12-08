import { Link } from "react-router-dom";
import { MagneticButton } from "../components/ui/MagneticButton";
import { WatchFace } from "../components/watch/WatchFace";
import { collectionLines } from "../config/site";

export function NotFound() {
  return (
    <section className="not-found" aria-labelledby="not-found-title">
      <div className="not-found-copy">
        <div className="eyebrow">Page not found · H.404</div>
        <h1 id="not-found-title" className="display">
          This hour does not exist.
        </h1>
        <p className="lede">
          The page you asked for has no reference in the maison — a retired calibre, or a link
          copied by hand. The meridian still points at twelve.
        </p>

        <div className="not-found-actions">
          <MagneticButton to="/collection">Browse the collection</MagneticButton>
          <MagneticButton to="/finder" variant="ghost">
            Find your watch
          </MagneticButton>
        </div>

        <nav className="not-found-links" aria-label="Popular pages">
          <span className="not-found-label">Or continue with</span>
          <ul>
            {collectionLines.map((line) => (
              <li key={line.slug}>
                <Link to={`/collection/${line.slug}`}>{line.name}</Link>
              </li>
            ))}
            <li>
              <Link to="/journal">Journal</Link>
            </li>
            <li>
              <Link to="/boutique">Boutiques</Link>
            </li>
          </ul>
        </nav>
      </div>

      <figure className="not-found-dial">
        <WatchFace
          size={300}
          caseMetal="gold"
          dial="#0d0b09"
          dialText="#f4efe6"
          markers="baton"
          hands="dauphine"
          bezel="none"
          strap="leather"
          strapColor="#2a1f18"
          dateWindow={false}
          animate={false}
          hours={4}
          minutes={4}
        />
        <figcaption>Stopped at 4:04 — reference H.404</figcaption>
      </figure>
    </section>
  );
}
