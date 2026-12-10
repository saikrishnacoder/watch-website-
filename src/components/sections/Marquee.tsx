import { site } from "../../config/site";

/**
 * The house lines, set as a band.
 *
 * It used to run as a ticker. A ticker can only ever show part of the word at
 * each edge, which reads as a sliced letter on a small screen — so the band now
 * wraps and centres, and every word is whole at every width.
 */
export function Marquee() {
  return (
    <div className="marquee-wrap">
      <div className="marquee">
        <p className="marquee-track">
          {site.marquee.map((item) => (
            <span key={item}>{item}</span>
          ))}
        </p>
      </div>
    </div>
  );
}
