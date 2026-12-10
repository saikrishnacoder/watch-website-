import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { motion, useScroll, useSpring } from "framer-motion";
import { BrandMark } from "../brand/BrandMark";
import { Picture } from "../ui/Picture";
import { site } from "../../config/site";
import { useCabinet } from "../../context/CabinetContext";
import { useCart } from "../../context/CartContext";
import { useMotion } from "../../context/MotionContext";
import { useUI } from "../../context/UIContext";
import { nextMegaOpen, navHidesOnScroll } from "../../lib/nav-menu";

const SECONDARY_LINKS = [
  { to: "/", label: "Home" },
  { to: "/journal", label: "Journal" },
  { to: "/atelier", label: "The Atelier" },
  { to: "/services", label: "Services" },
  { to: "/heritage", label: "Heritage" },
  { to: "/compose", label: "Compose" },
  { to: "/compare", label: "Compare" },
];

export function Navbar() {
  const { count } = useCart();
  const { wish } = useCabinet();
  const { setCartOpen, setSearchOpen, menuOpen, setMenuOpen } = useUI();
  const { reduceMotion, userReduce, setUserReduce } = useMotion();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 80, damping: 20 });
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mega, setMega] = useState(false);
  const megaHoverOpened = useRef(false);
  const location = useLocation();
  const headerRef = useRef<HTMLDivElement>(null);
  const navListRef = useRef<HTMLUListElement>(null);
  const burgerRef = useRef<HTMLButtonElement>(null);
  const watchesRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
    setMega(false);
  }, [location.pathname, setMenuOpen]);

  useEffect(() => {
    let last = 0;
    let idle: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      setHidden(navHidesOnScroll(y, last, mega));
      last = y;
      // Tucked away while the page is moving, back the moment it stops: a bar
      // parked off-screen leaves its links unreachable.
      clearTimeout(idle);
      idle = setTimeout(() => setHidden(false), 420);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      clearTimeout(idle);
      window.removeEventListener("scroll", onScroll);
    };
  }, [mega]);

  useEffect(() => {
    if (!menuOpen) return;
    const first = navListRef.current?.querySelector<HTMLElement>("a, button");
    first?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, [menuOpen]);

  const closeMenu = () => {
    setMenuOpen(false);
    setMega(false);
    burgerRef.current?.focus();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (mega) {
        setMega(false);
        watchesRef.current?.focus();
        return;
      }
      if (menuOpen) closeMenu();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mega, menuOpen]);

  const onHeaderBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    if (!headerRef.current) return;
    const next = event.relatedTarget as Node | null;
    if (next && !headerRef.current.contains(next)) setMega(false);
  };

  const onListKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (event.key !== "Tab" || !menuOpen || !navListRef.current) return;
    const focusables = Array.from(
      navListRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'),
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

  return (
    <header className="site-header" ref={headerRef} onBlur={onHeaderBlur}>
      <div className={`utility-bar ${hidden && !menuOpen ? "is-hidden" : ""}`}>
        <span>{site.brand.seal}</span>
        <div>
          <NavLink to="/finder">WATCH FINDER</NavLink>
          <NavLink to="/heritage">HERITAGE</NavLink>
          <button
            type="button"
            className="motion-toggle"
            onClick={() => setUserReduce(!userReduce)}
            aria-pressed={reduceMotion}
          >
            {reduceMotion ? "Motion off" : "Motion on"}
          </button>
        </div>
      </div>
      <div
        className={`nav ${scrolled || mega ? "is-scrolled" : ""} ${hidden && !menuOpen ? "is-hidden" : ""}`}
        onFocus={() => setHidden(false)}
        onMouseLeave={() => {
          megaHoverOpened.current = false;
          setMega(false);
        }}
      >
        <BrandMark />
        <nav className="nav-primary" aria-label="Main">
          <ul
            id="primary-nav"
            ref={navListRef}
            className={`nav-links ${menuOpen ? "is-open" : ""}`}
            onKeyDown={onListKeyDown}
          >
            <li>
              <button
                ref={watchesRef}
                type="button"
                className={mega ? "active" : ""}
                aria-expanded={mega}
                aria-controls="nav-mega"
                onClick={() => {
                  const hoverOpened = megaHoverOpened.current;
                  megaHoverOpened.current = false;
                  setMega((open) => nextMegaOpen(open, hoverOpened));
                }}
                onMouseEnter={() => {
                  megaHoverOpened.current = true;
                  setMega(true);
                }}
              >
                WATCHES
              </button>
              {mega && (
                <div className="mega" id="nav-mega">
                  {site.collectionLines.map((line) => (
                    <NavLink key={line.slug} to={`/collection/${line.slug}`} className="mega-card">
                      <Picture src={line.image} alt="" sizes="180px" />
                      <div>
                        <strong>{line.name}</strong>
                        <span>{line.tagline}</span>
                      </div>
                    </NavLink>
                  ))}
                  <div className="mega-links">
                    <NavLink to="/collection">All watches</NavLink>
                    <NavLink to="/finder">Watch Finder</NavLink>
                    <NavLink to="/find">Find your watch</NavLink>
                    <NavLink to="/compare">Compare</NavLink>
                    <NavLink to="/journal">Journal</NavLink>
                    <NavLink to="/maison">The maison</NavLink>
                    <NavLink to="/heritage">Heritage</NavLink>
                    <NavLink to="/motion">Motion studies</NavLink>
                  </div>
                </div>
              )}
            </li>
            <li>
              <NavLink to="/finder">WATCH FINDER</NavLink>
            </li>
            <li>
              <NavLink to="/maison">WORLD OF {site.brand.name}</NavLink>
            </li>
            <li>
              <NavLink to="/boutique">BOUTIQUES</NavLink>
            </li>
            <li className="nav-secondary">
              <ul>
                {SECONDARY_LINKS.map((link) => (
                  <li key={link.to}>
                    <NavLink to={link.to} onClick={closeMenu}>
                      {link.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </li>
          </ul>
        </nav>
        <div className="nav-actions">
          <NavLink to="/wishlist" className="icon-btn" aria-label="Wishlist">
            ♥
            {wish.length > 0 && (
              <span className="cart-count" aria-hidden="true">
                {wish.length}
              </span>
            )}
          </NavLink>
          <button className="icon-btn" aria-label="Search" onClick={() => setSearchOpen(true)}>
            <SearchIcon />
          </button>
          <button className="icon-btn" aria-label="Cart" onClick={() => setCartOpen(true)}>
            <BagIcon />
            {count > 0 && (
              <span className="cart-count" aria-hidden="true">
                {count}
              </span>
            )}
          </button>
          <button
            ref={burgerRef}
            className="burger"
            aria-label={menuOpen ? "Close menu" : "Menu"}
            aria-expanded={menuOpen}
            aria-controls="primary-nav"
            onClick={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
        <motion.div className="scroll-progress" style={{ scaleX: progress }} />
      </div>
    </header>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l5 5" />
    </svg>
  );
}

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" focusable="false">
      <path d="M6 8h12l-1 12H7L6 8z" />
      <path d="M9 8V7a3 3 0 0 1 6 0v1" />
    </svg>
  );
}
