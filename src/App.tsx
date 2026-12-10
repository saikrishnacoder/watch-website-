import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { site } from "./config/site";
import { CartDrawer } from "./components/layout/CartDrawer";
import { CompareBar } from "./components/layout/CompareBar";
import { CookieBanner } from "./components/layout/CookieBanner";
import { CustomCursor } from "./components/layout/CustomCursor";
import { Footer } from "./components/layout/Footer";
import { Navbar } from "./components/layout/Navbar";
import { Preloader } from "./components/layout/Preloader";
import { SearchOverlay } from "./components/layout/SearchOverlay";
import { RouteWipe } from "./components/motion/RouteWipe";
import { EASE_WIPE_TUPLE, WIPE_MS } from "./lib/motion";
import { SkipLink } from "./components/layout/SkipLink";
import { CabinetProvider } from "./context/CabinetContext";
import { CartProvider } from "./context/CartContext";
import { ConsentProvider } from "./context/ConsentContext";
import { MotionProvider, useMotion } from "./context/MotionContext";
import { UIProvider } from "./context/UIContext";
import { useSeo } from "./lib/seo";
import { Home } from "./pages/Home";

/**
 * Every non-home route is loaded on demand, so the landing page pays only for
 * the code it renders. Home stays eager because it is the entry route.
 */
const Atelier = lazy(() => import("./pages/Atelier").then((m) => ({ default: m.Atelier })));
const Boutique = lazy(() => import("./pages/Boutique").then((m) => ({ default: m.Boutique })));
const Collection = lazy(() => import("./pages/Collection").then((m) => ({ default: m.Collection })));
const CollectionFamily = lazy(() =>
  import("./pages/CollectionFamily").then((m) => ({ default: m.CollectionFamily })),
);
const Compare = lazy(() => import("./pages/Compare").then((m) => ({ default: m.Compare })));
const FindWatch = lazy(() => import("./pages/FindWatch").then((m) => ({ default: m.FindWatch })));
const Heritage = lazy(() => import("./pages/Heritage").then((m) => ({ default: m.Heritage })));
const Journal = lazy(() => import("./pages/Journal").then((m) => ({ default: m.Journal })));
const JournalArticle = lazy(() => import("./pages/JournalArticle").then((m) => ({ default: m.JournalArticle })));
const Maison = lazy(() => import("./pages/Maison").then((m) => ({ default: m.Maison })));
const MotionLab = lazy(() => import("./pages/MotionLab").then((m) => ({ default: m.MotionLab })));
const Configurator = lazy(() => import("./pages/Configurator").then((m) => ({ default: m.Configurator })));
const NotFound = lazy(() => import("./pages/NotFound").then((m) => ({ default: m.NotFound })));
const Privacy = lazy(() => import("./pages/Privacy").then((m) => ({ default: m.Privacy })));
const Product = lazy(() => import("./pages/Product").then((m) => ({ default: m.Product })));
const Services = lazy(() => import("./pages/Services").then((m) => ({ default: m.Services })));
const WatchFinder = lazy(() => import("./pages/WatchFinder").then((m) => ({ default: m.WatchFinder })));
const Wishlist = lazy(() => import("./pages/Wishlist").then((m) => ({ default: m.Wishlist })));

export default function App() {
  return (
    <MotionProvider>
      <ConsentProvider>
        <AppShell />
      </ConsentProvider>
    </MotionProvider>
  );
}

function AppShell() {
  const location = useLocation();
  const { reduceMotion } = useMotion();
  const prefersReduce = useReducedMotion();
  const quiet = reduceMotion || Boolean(prefersReduce);
  const firstPaint = useRef(true);

  useEffect(() => {
    firstPaint.current = false;
  }, [location.pathname]);

  useEffect(() => {
    const root = document.documentElement;
    const theme = site.theme;
    root.style.setProperty("--bg", theme.bg);
    root.style.setProperty("--bg-elevated", theme.bgElevated);
    root.style.setProperty("--bg-soft", theme.bgSoft);
    root.style.setProperty("--ink", theme.ink);
    root.style.setProperty("--muted", theme.muted);
    root.style.setProperty("--gold", theme.gold);
    root.style.setProperty("--gold-soft", theme.goldSoft);
    root.style.setProperty("--line", theme.line);
    root.style.setProperty("--danger", theme.danger);
    root.style.setProperty("--font-display", theme.fontDisplay);
    root.style.setProperty("--font-body", theme.fontBody);
  }, []);

  useSeo(location.pathname);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: quiet ? "auto" : "smooth" });
  }, [location.pathname, quiet]);

  return (
    <CartProvider>
      <CabinetProvider>
        <UIProvider>
          <div className="app-shell">
            <SkipLink />
            <CookieBanner />
            <BootSequence />
            <CustomCursor />
            <RouteWipe />
            <Navbar />
            <SearchOverlay />
            <CartDrawer />
            <CompareBar />
            <AnimatePresence mode="wait">
              <motion.main
                id="main"
                tabIndex={-1}
                key={location.pathname}
                initial={false}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={
                  quiet
                    ? { duration: 0 }
                    : { duration: WIPE_MS / 1000, ease: EASE_WIPE_TUPLE }
                }
              >
                <Suspense fallback={<div className="route-pending" aria-busy="true" />}>
                  <Routes location={location}>
                    <Route path="/" element={<Home />} />
                    <Route path="/collection" element={<Collection />} />
                    <Route path="/collection/:slug" element={<CollectionFamily />} />
                    <Route path="/watch/:slug" element={<Product />} />
                    <Route path="/finder" element={<WatchFinder />} />
                    <Route path="/find" element={<FindWatch />} />
                    <Route path="/compare" element={<Compare />} />
                    <Route path="/wishlist" element={<Wishlist />} />
                    <Route path="/journal" element={<Journal />} />
                    <Route path="/journal/:slug" element={<JournalArticle />} />
                    <Route path="/services" element={<Services />} />
                    <Route path="/maison" element={<Maison />} />
                    <Route path="/heritage" element={<Heritage />} />
                    <Route path="/atelier" element={<Atelier />} />
                    <Route path="/motion" element={<MotionLab />} />
                    <Route path="/compose" element={<Configurator />} />
                    <Route path="/configurator" element={<Navigate to="/compose" replace />} />
                    <Route path="/boutique" element={<Boutique />} />
                    <Route path="/privacy" element={<Privacy />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </motion.main>
            </AnimatePresence>
            <Footer />
          </div>
        </UIProvider>
      </CabinetProvider>
    </CartProvider>
  );
}

function BootSequence() {
  const location = useLocation();
  const { softwareGL } = useMotion();
  const booted = useRef(false);
  const [painted, setPainted] = useState(false);

  // The opening curtain is mounted only after the browser has painted the real
  // page once, so the preloader and intro cannot delay first contentful paint.
  useEffect(() => {
    let second = 0;
    const started = performance.now();
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        // On a slow device the curtain would land after the page is already
        // readable and only sit in front of it, so it is skipped instead.
        if (performance.now() - started < 900) setPainted(true);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, []);

  // The home page goes straight from first paint to the hero: no splash curtain
  // in front of the largest-contentful element.
  if (!painted || booted.current || softwareGL || location.pathname === "/") return null;
  return <Preloader />;
}
