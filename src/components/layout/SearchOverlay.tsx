import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { site } from "../../config/site";
import { useUI } from "../../context/UIContext";

export function SearchOverlay() {
  const { searchOpen, setSearchOpen } = useUI();
  const [query, setQuery] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!searchOpen) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input'),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      returnFocus.current?.focus();
    };
  }, [searchOpen, setSearchOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return site.products.slice(0, 5);
    return site.products.filter((product) =>
      [product.name, product.collection, product.tagline, product.reference, product.material]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [query]);

  return (
    <AnimatePresence>
      {searchOpen && (
        <>
          <motion.div
            className="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSearchOpen(false)}
          />
          <motion.div
            ref={panelRef}
            className="search-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="search-title"
            initial={{ y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -24, opacity: 0 }}
          >
            <header>
              <h2 id="search-title">Search the maison</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
              >
                ×
              </button>
            </header>
            <label className="visually-hidden" htmlFor="search-input">
              Search timepieces by name, collection or reference
            </label>
            <input
              id="search-input"
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Chronograph, gold, sport…"
            />
            <p className="visually-hidden" role="status">
              {results.length} {results.length === 1 ? "timepiece" : "timepieces"} found
            </p>
            <div className="search-results">
              {results.map((product) => (
                <Link
                  key={product.slug}
                  className="search-hit"
                  to={`/watch/${product.slug}`}
                  onClick={() => setSearchOpen(false)}
                >
                  <strong>{product.name}</strong>
                  <span>
                    {product.collection} · {product.reference}
                  </span>
                </Link>
              ))}
              {results.length === 0 && <p className="empty">No timepieces match that search.</p>}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
