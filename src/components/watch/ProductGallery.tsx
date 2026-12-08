import { useCallback, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { site, type WatchDesign } from "../../config/site";
import type { GalleryView } from "../../data/gallery";
import { Picture } from "../ui/Picture";
import { useMotion } from "../../context/MotionContext";
import { WatchFace } from "./WatchFace";

type ProductGalleryProps = {
  views: GalleryView[];
  name: string;
  reference: string;
  design: WatchDesign;
};

type PlateState = "loading" | "ready" | "missing";

export function ProductGallery({ views, name, reference, design }: ProductGalleryProps) {
  const { reduceMotion } = useMotion();
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const [plateStates, setPlateStates] = useState<Record<string, PlateState>>({});
  const stageRef = useRef<HTMLDivElement>(null);

  const total = views.length;
  const view = views[index];
  const plateState = plateStates[view.key] ?? (view.kind === "drawing" ? "ready" : "loading");

  const select = useCallback(
    (next: number) => {
      setIndex(((next % total) + total) % total);
      setZoomed(false);
      setOrigin("50% 50%");
    },
    [total],
  );

  const step = (delta: number) => select(index + delta);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      step(1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      step(-1);
    } else if (event.key === "Escape" && zoomed) {
      setZoomed(false);
      setOrigin("50% 50%");
      stageRef.current?.querySelector<HTMLButtonElement>(".pg-zoom")?.focus();
    }
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!zoomed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((event.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((event.clientY - rect.top) / rect.height) * 100));
    setOrigin(`${x}% ${y}%`);
  };

  const mark = (key: string, state: PlateState) =>
    setPlateStates((current) => ({ ...current, [key]: state }));

  return (
    <figure className="pg" onKeyDown={onKeyDown}>
      <div className={`pg-stage ${zoomed ? "is-zoomed" : ""}`} ref={stageRef}>
        <div
          className="pg-viewport"
          onPointerMove={onPointerMove}
          onClick={() => setZoomed((current) => !current)}
          role="presentation"
        >
          {plateState === "loading" && <span className="pg-shimmer" aria-hidden="true" />}

          <div className="pg-plate" style={{ transformOrigin: origin }}>
            {view.kind === "drawing" ? (
              <WatchFace
                {...design}
                brand={site.brand.name}
                size={440}
                animate={!reduceMotion}
                className="pg-dial"
              />
            ) : plateState === "missing" ? (
              <div className="pg-slot">
                <span className="pg-slot-mark" aria-hidden="true" />
                <p>Photograph to be supplied</p>
                <span>{reference} · {view.label}</span>
              </div>
            ) : (
              view.src && (
                <Picture
                  src={view.src}
                  alt={view.alt ?? `${name}, ${view.label}`}
                  width={1200}
                  height={1600}
                  priority={index === 0}
                  sizes="(min-width: 900px) 55vw, 100vw"
                  onLoad={() => mark(view.key, "ready")}
                  onError={() => mark(view.key, "missing")}
                />
              )
            )}
          </div>
        </div>

        <div className="pg-chrome">
          <span className="pg-counter" aria-live="polite">
            {String(index + 1).padStart(2, "0")}<i aria-hidden="true"> / </i>{String(total).padStart(2, "0")}
          </span>
          <div className="pg-actions">
            <button
              type="button"
              className="pg-arrow"
              onClick={() => step(-1)}
              aria-label={`Previous view of ${name}`}
            >
              ←
            </button>
            <button
              type="button"
              className={`pg-zoom ${zoomed ? "is-on" : ""}`}
              aria-pressed={zoomed}
              onClick={() => setZoomed((current) => !current)}
            >
              {zoomed ? "Reset" : "Zoom"}
            </button>
            <button
              type="button"
              className="pg-arrow"
              onClick={() => step(1)}
              aria-label={`Next view of ${name}`}
            >
              →
            </button>
          </div>
        </div>
      </div>

      <figcaption className="pg-caption">
        <span className="pg-caption-label">{view.label}</span>
        <span className="pg-caption-text">{view.caption}</span>
      </figcaption>

      <div className="pg-thumbs" role="group" aria-label={`Views of ${name}`}>
        {views.map((item, itemIndex) => {
          const active = itemIndex === index;
          const thumbState = plateStates[item.key] ?? (item.kind === "drawing" ? "ready" : "loading");
          return (
            <button
              key={item.key}
              type="button"
              className={active ? "is-on" : ""}
              aria-label={`View ${itemIndex + 1}: ${item.label}`}
              aria-pressed={active}
              onClick={() => select(itemIndex)}
            >
              {item.kind === "drawing" ? (
                <span className="pg-thumb-dial" aria-hidden="true">
                  <WatchFace {...design} brand="" decorative size={58} animate={false} />
                </span>
              ) : thumbState === "missing" ? (
                <span className="pg-thumb-slot" aria-hidden="true" />
              ) : (
                item.src && <Picture src={item.src} alt="" width={96} height={128} sizes="96px" />
              )}
            </button>
          );
        })}
      </div>
    </figure>
  );
}
