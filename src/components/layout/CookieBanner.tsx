import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useConsent } from "../../context/ConsentContext";

export function CookieBanner() {
  const { consent, acceptAll, essentialOnly } = useConsent();
  const ref = useRef<HTMLDivElement>(null);
  const open = consent === "unset";

  useEffect(() => {
    const banner = ref.current;
    const root = document.documentElement;
    if (!open || !banner) {
      root.style.removeProperty("--consent-h");
      return;
    }
    const set = () => root.style.setProperty("--consent-h", `${Math.round(banner.offsetHeight) + 32}px`);
    set();
    const observer = new ResizeObserver(set);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--consent-h");
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="cookie-banner"
      ref={ref}
      role="dialog"
      aria-labelledby="cookie-title"
      aria-describedby="cookie-copy"
    >
      <div>
        <h2 id="cookie-title">Cookies</h2>
        <p id="cookie-copy">
          Necessary cookies keep your tray and motion preference. Analytics fire only if you allow them — no advertising
          pixels, no third-party heatmaps.{" "}
          <Link to="/privacy">Privacy</Link>
        </p>
      </div>
      <div className="cookie-actions">
        <button type="button" className="btn btn-ghost" onClick={essentialOnly}>
          Essential only
        </button>
        <button type="button" className="btn" onClick={acceptAll}>
          Allow analytics
        </button>
      </div>
    </div>
  );
}
