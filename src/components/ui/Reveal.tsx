import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useMotion } from "../../context/MotionContext";
import { DURATION, EASE_EXPO_TUPLE, REVEAL_BLUR, SECONDS } from "../../lib/motion";

type RevealProps = {
  children: ReactNode;
  delay?: number;
  className?: string;
  y?: number;
};

/**
 * The maison's entrance for a block of content: it rises a short way and
 * sharpens from 4px of blur on expo.out, the same curve and duration the
 * word-by-word reveals use. Not a generic fade — a block and a heading read
 * as the same gesture at two scales.
 */
export function Reveal({ children, delay = 0, className, y = 18 }: RevealProps) {
  const { reduceMotion } = useMotion();
  if (reduceMotion) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y, filter: `blur(${REVEAL_BLUR}px)` }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{
        duration: SECONDS(DURATION.reveal),
        delay,
        ease: EASE_EXPO_TUPLE,
      }}
    >
      {children}
    </motion.div>
  );
}
