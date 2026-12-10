import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Link } from "react-router-dom";
import { formatPrice, site } from "../../config/site";
import { useCart } from "../../context/CartContext";
import { useUI } from "../../context/UIContext";
import { MagneticButton } from "../ui/MagneticButton";
import { DURATION, EASE_WIPE_TUPLE, SECONDS } from "../../lib/motion";
import { WatchFace } from "../watch/WatchFace";

export function CartDrawer() {
  const { cartOpen, setCartOpen } = useUI();
  const { lines, total, setQty, remove } = useCart();

  const drawerRef = useRef<HTMLElement | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!cartOpen) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const close = drawerRef.current?.querySelector<HTMLElement>(".icon-btn");
    close?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setCartOpen(false);
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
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
  }, [cartOpen, setCartOpen]);

  return (
    <AnimatePresence>
      {cartOpen && (
        <>
          <motion.div
            className="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCartOpen(false)}
          />
          <motion.aside
            ref={drawerRef}
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-title"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: SECONDS(DURATION.wipe), ease: EASE_WIPE_TUPLE }}
          >
            <header>
              <h2 id="cart-title">Your selection</h2>
              <button className="icon-btn" onClick={() => setCartOpen(false)} aria-label="Close cart">
                ×
              </button>
            </header>
            {lines.length === 0 ? (
              <p className="empty">Your tray is empty. The collection is waiting.</p>
            ) : (
              <div>
                {lines.map(({ product, qty }) => (
                  <div className="cart-line" key={product.slug}>
                    <WatchFace {...product.design} brand={site.brand.name} size={88} animate={false} />
                    <div>
                      <h3>{product.name}</h3>
                      <p>{formatPrice(product.price)}</p>
                      <div className="qty">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${product.name}`}
                          onClick={() => setQty(product.slug, qty - 1)}
                        >
                          -
                        </button>
                        <span>{qty}</span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${product.name}`}
                          onClick={() => setQty(product.slug, qty + 1)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <button className="icon-btn" onClick={() => remove(product.slug)} aria-label="Remove">
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="drawer-foot">
              <div className="total">
                <span>Total</span>
                <strong>{formatPrice(total)}</strong>
              </div>
              <MagneticButton
                to={lines.length ? "/boutique" : "/collection"}
                onClick={() => setCartOpen(false)}
              >
                {lines.length ? "Reserve in boutique" : "Browse collection"}
              </MagneticButton>
              <div style={{ height: 10 }} />
              <MagneticButton variant="ghost" to="/collection" onClick={() => setCartOpen(false)}>
                Continue
              </MagneticButton>
              <p className="form-note">
                Reservations are confirmed by your nearest maison.{" "}
                <Link to="/boutique" onClick={() => setCartOpen(false)}>
                  Book a viewing
                </Link>
                .
              </p>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
