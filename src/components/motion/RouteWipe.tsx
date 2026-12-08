import { useEffect, useRef, useState } from "react";
import { useMotion } from "../../context/MotionContext";
import { useLocation } from "react-router-dom";

/**
 * The route change is a gold-line wipe: the page curtain closes downward with
 * a 1px meridian drawn across its middle, the route swaps underneath, and the
 * curtain retracts upward. Under reduced motion it is a simple opacity gate
 * for one frame.
 */
export function RouteWipe() {
  const location = useLocation();
  const { reduceMotion } = useMotion();
  const firstRoute = useRef(true);
  const [phase, setPhase] = useState<"idle" | "in" | "out">("idle");
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    if (pendingPath !== location.pathname) return; // the swap waits for the curtain
    if (phase === "out") {
      const id = window.setTimeout(() => setPhase("idle"), 380);
      return () => window.clearTimeout(id);
    }
  }, [location.pathname, pendingPath, phase]);

  useEffect(() => {
    if (firstRoute.current) return;
    if (reduceMotion) {
      setPendingPath(location.pathname);
      setPhase("idle");
      return;
    }
    setPhase("in");
    const id = window.setTimeout(() => {
      setPendingPath(location.pathname);
      setPhase("out");
    }, 340);
    return () => window.clearTimeout(id);
  }, [location.pathname, reduceMotion]);

  if (reduceMotion || phase === "idle") return null;

  return (
    <div className={`route-wipe ${phase === "in" ? "is-in" : "is-out"}`} aria-hidden="true">
      <div className="route-wipe-panel" />
      <div className="route-wipe-line" />
    </div>
  );
}
