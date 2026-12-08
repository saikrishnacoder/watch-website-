import { useEffect, useRef } from "react";
import { useMotion } from "../../context/MotionContext";

/**
 * Cursor states, all driven by one data attribute: any element (or its
 * ancestor) may declare `data-cursor="orbit" | "plus"`. Over a 3D stage the
 * ring grows into a small "drag to orbit" chip; over the configurator's
 * interactive zones it becomes a "+". Everything degrades to the native
 * cursor on touch and under reduced motion.
 */
export function CustomCursor() {
  const ring = useRef<HTMLDivElement>(null);
  const { reduceMotion, coarsePointer } = useMotion();

  useEffect(() => {
    const node = ring.current;
    if (!node || coarsePointer || reduceMotion) return;

    let x = 0;
    let y = 0;
    let tx = 0;
    let ty = 0;
    let frame = 0;

    const setState = (state: string | null) => {
      node.classList.toggle("is-orbit", state === "orbit");
      node.classList.toggle("is-plus", state === "plus");
    };

    const onMove = (event: MouseEvent) => {
      x = event.clientX;
      y = event.clientY;
      node.classList.add("is-on");
      const target = event.target as HTMLElement | null;
      const declared = target?.closest<HTMLElement>("[data-cursor]");
      const state = declared?.dataset.cursor ?? null;
      if (state) {
        setState(state);
        document.body.setAttribute("data-cursor-active", "");
      } else {
        setState(null);
        const hover = target?.closest("a, button, input, textarea, .product-card");
        node.classList.toggle("is-hover", Boolean(hover));
        if (hover) {
          document.body.setAttribute("data-cursor-active", "");
        } else {
          document.body.removeAttribute("data-cursor-active");
        }
      }
    };

    const onLeave = () => {
      node.classList.remove("is-on");
      document.body.removeAttribute("data-cursor-active");
    };

    const tick = () => {
      tx += (x - tx) * 0.18;
      ty += (y - ty) * 0.18;
      node.style.transform = `translate(${tx - node.offsetWidth / 2}px, ${ty - node.offsetHeight / 2}px)`;
      frame = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove);
    document.documentElement.addEventListener("mouseleave", onLeave);
    frame = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      cancelAnimationFrame(frame);
      document.body.removeAttribute("data-cursor-active");
    };
  }, [coarsePointer, reduceMotion]);

  if (coarsePointer || reduceMotion) return null;

  return (
    <div className="cursor-ring" ref={ring} aria-hidden="true">
      <span className="cursor-label" data-label="orbit">
        Drag to orbit
      </span>
      <span className="cursor-label" data-label="plus">
        +
      </span>
    </div>
  );
}
