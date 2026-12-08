import { useEffect, useRef, useState, type ElementType } from "react";
import { useMotion } from "../../context/MotionContext";

type BlurTextRevealProps = {
  as?: ElementType;
  children: string;
  /** "mask" rises each word out of a soft mask (headings); "fade" blurs words in (body copy). */
  mode?: "mask" | "fade";
  stagger?: number;
  delay?: number;
  className?: string;
};

/**
 * One reveal system for all text: headings rise word by word out of a mask,
 * body copy blurs in with a light stagger. The full string stays in the DOM
 * as a visually hidden span, so crawlers and screen readers read it exactly
 * as before. Under reduced motion (or before JS mounts) the text is simply
 * there, never faded to invisible.
 */
export function BlurTextReveal({
  as: Tag = "span",
  children,
  mode = "mask",
  stagger = 60,
  delay = 0,
  className = "",
}: BlurTextRevealProps) {
  const { reduceMotion } = useMotion();
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (reduceMotion) return;
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduceMotion]);

  if (reduceMotion) {
    return (
      <Tag ref={ref as never} className={className}>
        {children}
      </Tag>
    );
  }

  const words = children.split(/\s+/).filter(Boolean);

  return (
    <Tag ref={ref as never} className={`reveal reveal-${mode} ${visible ? "is-in" : ""} ${className}`.trim()}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true" className="reveal-words">
        {words.map((word, index) => (
          <span key={`${word}-${index}`}>
            {index > 0 ? " " : null}
            <span
              className="reveal-word"
              style={{ transitionDelay: `${delay + index * stagger}ms` }}
            >
              <span className="reveal-inner">{word}</span>
            </span>
          </span>
        ))}
      </span>
    </Tag>
  );
}
