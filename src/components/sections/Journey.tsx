import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getProduct, site } from "../../config/site";
import { useMotion } from "../../context/MotionContext";
import { StageLoader } from "../ui/StageLoader";
import { WatchFace } from "../watch/WatchFace";
import { MagneticButton } from "../ui/MagneticButton";
import { deviceTier, tierQuality } from "../../lib/watch-quality";
import { scheduleAfterPaint } from "../../lib/stage-load";
import { ACTS, EXPLODED_PARTS } from "../../lib/journey";
import { startRoomTone, type RoomTone } from "../../lib/room-tone";


/**
 * The four-act story: the watch is the layout.
 *
 * One scene is pinned for four screens of scroll. Act I pushes into the gold
 * meridian, Act II opens the watch into its parts while the lens walks 30°
 * around it, Act III dives onto the balance, Act IV pulls back to the still
 * life on the bench and resolves the call to action. The camera reads the same
 * progress number the copy does, so a phone, a laptop and a screen reader all
 * get the same story — at their own pace.
 */

// The bench is three.js: it must never hold up the copy. The stage mounts after
// first paint and fades in on its own frame.
const JourneyStage = lazy(() =>
  import("../motion/JourneyStage").then((module) => ({ default: module.JourneyStage })),
);

const SPECS = [
  { part: "Case", spec: "39.5 mm, 9.4 mm — bevels cut by hand", detail: "Gold, three finishes" },
  { part: "Dial", spec: "Grand feu enamel over a hand-turned guilloché", detail: "Fired six times" },
  { part: "Movement", spec: "H-12 — 217 components, five-position regulation", detail: "72 h reserve" },
  { part: "Strap", spec: "Alligator, folded and stitched at the bench", detail: "20 mm at the lugs" },
];

export function Journey() {
  const featured = getProduct(site.hero.featuredSlug) ?? site.products[0];
  const { reduceMotion, webgl, softwareGL, saveData, memory, cores, lowPower } = useMotion();
  const [failed, setFailed] = useState(false);
  const [armed, setArmed] = useState(false);
  const [ready, setReady] = useState(false);
  const [motionOn, setMotionOn] = useState(false);
  const [force3d, setForce3d] = useState(false);
  const [act, setAct] = useState(0);

  const trackRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const leadersRef = useRef<HTMLDivElement>(null);
  const finaleRef = useRef<HTMLDivElement>(null);
  const panelRefs = useRef<(HTMLElement | null)[]>([]);
  const toneRef = useRef<RoomTone | null>(null);
  const progressRef = useRef(0);
  const [soundOn, setSoundOn] = useState(false);

  // A software rasteriser is served the still, not a live loop: it can draw the
  // scene, but the draw lands as a multi-second main-thread block, and a story
  // that costs seconds of block is not a story. One tap offers the loop back.
  const tier = deviceTier({
    width: typeof window === "undefined" ? 1440 : window.innerWidth,
    memory,
    cores,
    webgl,
    softwareGL,
    saveData,
    lowPower,
  });
  const poster = tier === "poster" && !force3d;
  const cinematic = !poster && !failed;
  const quality = force3d ? "low" : tierQuality(tier);
  const still = reduceMotion && !motionOn;
  // Reduced motion gets a composed still — not a photograph — and a one-tap
  // opt-in to the full motion.
  const animate = cinematic && !still;
  const pinned = animate;

  useEffect(() => {
    if (!cinematic) return;
    const track = trackRef.current;
    if (!track || typeof IntersectionObserver === "undefined") {
      return scheduleAfterPaint(() => setArmed(true));
    }
    // The story is three screens down: its geometry, its shaders and its GLB-free
    // scene cost are built when the act approaches the viewport, never during
    // load. One screen of margin keeps the first act seamless.
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        setArmed(true);
      },
      { rootMargin: "60% 0px" },
    );
    observer.observe(track);
    return () => observer.disconnect();
  }, [cinematic]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !animate) return;
    // GSAP and Lenis are the scroll engine, not the page: they arrive with the
    // story, after the hero's first paint, so they cost the LCP nothing.
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    void import("../../lib/scroll-story").then(({ createLenis, createStoryTimeline }) => {
      if (cancelled) return;
      const lenis = createLenis();
      const timeline = createStoryTimeline(track, {
        onAct: setAct,
        panels: panelRefs.current,
        finale: finaleRef.current,
        onProgress: (value) => {
          progressRef.current = value;
          railRef.current?.style.setProperty("--journey-progress", String(value * 100));
          // The sound layer is on the same clock as the lens: the tick swells
          // for the escapement and recedes after it.
          toneRef.current?.setProgress(value);
        },
      });
      cleanup = () => {
        timeline.destroy();
        lenis?.destroy();
        railRef.current?.style.setProperty("--journey-progress", "0");
      };
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [animate]);

  // Nothing plays on its own: the tone exists only after the visitor asks for it.
  useEffect(
    () => () => {
      toneRef.current?.stop();
      toneRef.current = null;
    },
    [],
  );

  const toggleSound = () => {
    if (toneRef.current) {
      toneRef.current.stop();
      toneRef.current = null;
      setSoundOn(false);
      return;
    }
    const tone = startRoomTone();
    if (!tone) return;
    tone.setProgress(progressRef.current);
    toneRef.current = tone;
    setSoundOn(true);
  };

  const stage = armed ? (
    <Suspense fallback={null}>
      <JourneyStage
        design={featured.design}
        quality={quality}
        pinRef={pinRef}
        leadersRef={leadersRef}
        still={still}
        onReady={() => setReady(true)}
        onFail={() => setFailed(true)}
      />
    </Suspense>
  ) : null;

  const actions = (
    <>
      <div className="journey-actions">
        <MagneticButton to={site.hero.primaryCta.href}>{site.hero.primaryCta.label}</MagneticButton>
        <MagneticButton variant="ghost" to={site.hero.secondaryCta.href}>
          {site.hero.secondaryCta.label}
        </MagneticButton>
      </div>
      <Link className="journey-link" to={`/watch/${featured.slug}`}>
        Or read the {featured.name} in full
      </Link>
    </>
  );

  const panels = [
    <section key="meridian" className="journey-panel journey-panel-meridian" data-act="meridian" aria-labelledby="journey-title">
      <p className="journey-eyebrow">{site.hero.eyebrow}</p>
      <h1 className="journey-title" id="journey-title">
        A gold line at 12.
      </h1>
      <p className="journey-lede">
        Every HORLOGE is read from one place. The meridian is set in solid gold at twelve and
        finished by hand, so that a single glance settles the hour — and the light answers it.
      </p>
      <p className="journey-aside">Time, composed. Five collections; one meridian.</p>
      {still ? (
        <button className="journey-motion" type="button" onClick={() => setMotionOn(true)}>
          Enable motion
        </button>
      ) : poster && webgl && !failed ? (
        <button className="journey-motion" type="button" onClick={() => setForce3d(true)}>
          Enable 3D
        </button>
      ) : null}
      {!animate && !still && (
        <p className="journey-hint">Scroll to read the four acts</p>
      )}
    </section>,

    <section key="measure" className="journey-panel journey-panel-measure" data-act="measure" aria-labelledby="journey-measure-title">
      <p className="journey-eyebrow">Act II — The Measure</p>
      <h2 className="journey-title" id="journey-measure-title">
        What the hand can measure.
      </h2>
      <p className="journey-lede">
        Four assemblies, one tolerance. Scroll and the case opens: the crystal lifts, the dial
        rises, the calibre settles beneath — each part held to the next by nothing but fit.
      </p>
      <dl className="journey-specs">
        {SPECS.map((row, index) => (
          <div className="journey-spec" key={row.part} style={{ ["--i" as string]: index }}>
            <span className="journey-spec-leader" aria-hidden="true" />
            <dt>{row.part}</dt>
            <dd>
              <span>{row.spec}</span>
              <em>{row.detail}</em>
            </dd>
          </div>
        ))}
      </dl>
    </section>,

    <section key="escapement" className="journey-panel journey-panel-escapement" data-act="escapement" aria-labelledby="journey-escapement-title">
      <p className="journey-eyebrow">Act III — The Escapement</p>
      <h2 className="journey-title" id="journey-escapement-title">
        Four beats a second, for a century.
      </h2>
      <p className="journey-lede">
        The balance swings through 240 degrees and returns, 28,800 times an hour. Beside it the
        hairspring opens and closes by a few hundredths of a millimetre — the whole of the
        watch&rsquo;s patience, coiled in gold.
      </p>
      <div className="journey-beats" aria-hidden="true">
        <span>4 Hz</span>
        <span>28,800 vph</span>
        <span>240°</span>
      </div>
    </section>,

    <section key="inheritance" className="journey-panel journey-panel-inheritance" data-act="inheritance" aria-labelledby="journey-inheritance-title">
      <p className="journey-eyebrow">Act IV — The Inheritance</p>
      <h2 className="journey-title" id="journey-inheritance-title">
        Time, composed.
      </h2>
      <p className="journey-lede">
        Five lines, one gold meridian. Watches for those who measure life in moments, not
        minutes — regulated in five positions, finished to be looked at.
      </p>
      {pinned ? null : actions}
    </section>,
  ];

  if (!animate) {
    // No pin, no scrub: the same four acts, stacked and readable, over a still
    // of the bench. The story is the copy; the 3D is a single composed frame.
    return (
      <section className="journey journey-static" id="home" aria-label="The Meridian, in four acts">
        <div className="journey-static-stage">
          {poster ? (
            <div className="journey-poster">
              {/* Backdrop still: the printed dial text would sit under the act's
                  copy, so the drawing carries no type of its own here. */}
              <WatchFace {...featured.design} brand={undefined} size={260} animate={false} decorative />
            </div>
          ) : (
            <div className="journey-stage-host" aria-busy={!ready}>
              <StageLoader still={still}>{stage}</StageLoader>
            </div>
          )}
          <div className="journey-scrim" aria-hidden="true" />
        </div>
        <div className="journey-static-acts">{panels}</div>
      </section>
    );
  }

  return (
    <section
      className="journey journey-pinned"
      id="home"
      ref={trackRef}
      aria-label="The Meridian, in four acts"
    >
      <div className="journey-pin" ref={pinRef} data-act={ACTS[act].id}>
        <div className="journey-stage-host" aria-busy={!ready}>
          <StageLoader>{stage}</StageLoader>
        </div>
        <div className="journey-scrim" aria-hidden="true" />
        <div className="journey-glow" aria-hidden="true" />

        {/* Act II's diagram: the stage projects each part into the frame and
            these leaders follow it — a hairline and one line of spec, no chrome. */}
        <div className="journey-leaders" ref={leadersRef} aria-hidden="true">
          {EXPLODED_PARTS.map((part) => (
            <span className="journey-leader" key={part.id} data-part={part.id}>
              <i className="journey-leader-dot" />
              <i className="journey-leader-rule" />
              <span className="journey-leader-text">
                <b>{part.label}</b>
                <em>{part.spec}</em>
              </span>
            </span>
          ))}
        </div>

        <div className="journey-panels">
          {panels.map((panel, index) => (
            <div
              className="journey-panel-wrap"
              key={ACTS[index].id}
              ref={(node) => {
                panelRefs.current[index] = node;
              }}
            >
              {panel}
            </div>
          ))}
        </div>

        <div className="journey-finale" ref={finaleRef}>
          {actions}
        </div>

        <nav className="journey-rail" ref={railRef} aria-label="The four acts">
          <span className="journey-rail-line" aria-hidden="true">
            <i />
          </span>
          <ol>
            {ACTS.map((item, index) => (
              <li key={item.id} className={index === act ? "is-active" : undefined}>
                <button
                  type="button"
                  onClick={() =>
                    void import("../../lib/scroll-story").then(({ scrollToAct }) => scrollToAct(index))
                  }
                  aria-current={index === act ? "step" : undefined}
                  aria-label={`Act ${item.numeral} — ${item.name}`}
                >
                  <span>{item.numeral}</span>
                  <em>{item.name}</em>
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <button
          type="button"
          className="journey-sound"
          onClick={toggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? "Turn the room tone off" : "Turn the room tone on"}
        >
          <span className="journey-sound-wave" aria-hidden="true" />
          <span>{soundOn ? "Sound on" : "Sound off"}</span>
        </button>

        <p className="journey-hint" aria-hidden="true">
          Scroll to open it · drag or arrow keys to turn
        </p>
      </div>
    </section>
  );
}
