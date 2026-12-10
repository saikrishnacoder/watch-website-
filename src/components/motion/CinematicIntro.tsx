import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { site } from "../../config/site";
import { imageVariant } from "../../lib/images";
import { track } from "../../lib/analytics";
import { BrandMark } from "../brand/BrandMark";
import {
  DURATION,
  EASE_EXPO_TUPLE,
  EASE_SOFT_TUPLE,
  EASE_WIPE_TUPLE,
  SECONDS,
} from "../../lib/motion";

/**
 * The opening still is a background image rather than an <img>: it is painted
 * after the hero, and a CSS background is never an LCP candidate, so the
 * cinematic frame cannot delay the largest-contentful paint.
 */
const stillBackground = {
  backgroundImage: `image-set(url("${imageVariant(site.hero.image, 480, "avif")}") 1x, url("${imageVariant(
    site.hero.image,
    832,
    "avif",
  )}") 2x)`,
} as React.CSSProperties;

type CinematicIntroProps = {
  open: boolean;
  onSkip: (reason: "skip" | "complete") => void;
};

export function CinematicIntro({ open, onSkip }: CinematicIntroProps) {
  const skipRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    track("intro_start");
    skipRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const timer = window.setTimeout(() => onSkip("complete"), 2400);
    const skip = () => onSkip("skip");
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onSkip("skip");
        return;
      }
      // Keyboard scrolling is as deliberate as a wheel gesture: a visitor who
      // presses End or Page Down must not be left behind a locked curtain.
      if (
        event.key === "End" ||
        event.key === "Home" ||
        event.key === "PageDown" ||
        event.key === "PageUp" ||
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === " "
      ) {
        onSkip("skip");
        return;
      }
      if (event.key === "Tab") {
        event.preventDefault();
        skipRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    // Any deliberate gesture closes the curtain too: a 6.4 s hold must never
    // keep a visitor from reaching the page. A pointerdown counts as one, and
    // because the curtain ignores pointer events the same click still lands on
    // whatever control was under it.
    const onPointerDown = () => onSkip("skip");
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("wheel", skip, { passive: true });
    window.addEventListener("touchmove", skip, { passive: true });
    return () => {
      document.body.style.overflow = previous;
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("wheel", skip);
      window.removeEventListener("touchmove", skip);
    };
  }, [open, onSkip]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="cinematic-intro"
          role="dialog"
          aria-modal="true"
          aria-label={`${site.brand.wordmark} introduction`}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: SECONDS(DURATION.handoff), ease: EASE_WIPE_TUPLE }}
        >
          <motion.div
            className="intro-still"
            style={stillBackground}
            aria-hidden
            initial={{ scale: 1.16 }}
            animate={{ scale: 1 }}
            transition={{ duration: 6.2, ease: EASE_SOFT_TUPLE }}
          />
          <div className="intro-veil" />
          <div className="intro-grain" aria-hidden />
          <div className="intro-stage">
            <BrandMark to={false} stacked size={56} />
            <motion.p
              className="eyebrow"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: 0.5,
                duration: SECONDS(DURATION.reveal),
                ease: EASE_EXPO_TUPLE,
              }}
            >
              {site.brand.seal}
            </motion.p>
            <motion.p
              id="intro-title"
              className="display"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                delay: 1.1,
                duration: SECONDS(DURATION.reveal),
                ease: EASE_EXPO_TUPLE,
              }}
            >
              {site.brand.motto}
            </motion.p>
            <motion.p
              className="lede"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{
                delay: 1.8,
                duration: SECONDS(DURATION.copy),
                ease: EASE_EXPO_TUPLE,
              }}
            >
              {site.brand.mottoEn}. A gold meridian at 12.
            </motion.p>
            <motion.span
              className="intro-meridian"
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ delay: 0.3, duration: 1.4, ease: EASE_SOFT_TUPLE }}
            />
          </div>
          <button
            ref={skipRef}
            className="intro-skip"
            type="button"
            onClick={() => onSkip("skip")}
          >
            Skip introduction
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
