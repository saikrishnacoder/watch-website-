import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { BlurTextReveal } from "../motion/BlurTextReveal";
import { getProduct, site } from "../../config/site";
import { useMotion } from "../../context/MotionContext";
import { startRoomTone, type RoomTone } from "../../lib/room-tone";
import { deviceTier, tierQuality } from "../../lib/watch-quality";
import { MagneticButton } from "../ui/MagneticButton";
import { Picture } from "../ui/Picture";
import { StageLoader } from "../ui/StageLoader";
import { scheduleAfterPaint } from "../../lib/stage-load";
import { useStageHandoff } from "../../lib/use-stage-handoff";
import { WatchFace } from "../watch/WatchFace";

const WatchStage = lazy(() =>
  import("../motion/WatchStage").then((module) => ({ default: module.WatchStage })),
);

const STAGE_CHAPTERS = [
  {
    index: "01",
    label: "The case",
    line: "A block of gold, turned on a lathe, then polished by hand for eleven hours.",
  },
  {
    index: "02",
    label: "The dial",
    line: "Guilloché cut in concentric rings, then the meridian drawn at twelve.",
  },
  {
    index: "03",
    label: "The calibre",
    line: "H-12: 217 components, regulated in five positions, finished to be looked at.",
  },
];

export function Hero() {
  const featured = getProduct(site.hero.featuredSlug) ?? site.products[0];
  const { reduceMotion, canParallax, webgl, softwareGL, saveData, memory, cores, lowPower } =
    useMotion();
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [tone, setTone] = useState<RoomTone | null>(null);
  // The scene is built after the first paint, not before it: the headline is
  // the LCP, so WebGL must never compete with it for the main thread.
  const [armed, setArmed] = useState(false);
  const [ready, setReady] = useState(false);
  // The wait state outlives `ready` by one crossfade, so the live canvas fades
  // up from a frame that is already painted rather than cutting to it.
  const loaderGone = useStageHandoff(ready);
  // Reduced motion gets a composed still — not a photograph — and a one-tap
  // opt-in to the full motion. `still` is what the stage reads.
  const [motionOn, setMotionOn] = useState(false);
  // The one tap that upgrades a poster device to the live scene.
  const [force3d, setForce3d] = useState(false);

  const trackRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const quiet = reduceMotion || paused || !canParallax;
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 720], [0, quiet ? 0 : 160]);
  const scale = useTransform(scrollY, [0, 720], [1, quiet ? 1 : 1.08]);
  // Devices too small — or too slow — to carry the scene get the lit still
  // instead: nothing is downloaded and no frame is drawn for them. They can ask
  // for the scene with one tap.
  const tier = deviceTier({
    width: window.innerWidth,
    memory,
    cores,
    webgl,
    softwareGL,
    saveData,
    lowPower,
  });
  const poster = !force3d && tier === "poster";
  const cinematic = !poster && !failed;
  const quality = force3d ? "low" : tierQuality(tier);
  const still = reduceMotion && !motionOn;

  // Sound is opt-in: the room tone and tick only start from this click, and
  // stop for good when the toggle goes off.
  const toggleTone = () => {
    if (tone) {
      tone.stop();
      setTone(null);
      return;
    }
    setTone(startRoomTone());
  };

  useEffect(() => () => tone?.stop(), [tone]);

  useEffect(() => {
    if (!cinematic) return;
    // Build the renderer once the browser is idle, so the copy paints first.
    return scheduleAfterPaint(() => setArmed(true));
  }, [cinematic]);

  if (!cinematic) {
    return (
      <section className="cinema-hero" id="home">
        <motion.div className="cinema-media" style={quiet ? undefined : { y, scale }}>
          <Picture
            className="cinema-bg"
            src={site.hero.image}
            alt={`${site.brand.name} ${featured.name} in the atelier`}
            sizes="100vw"
            priority
          />
        </motion.div>
        <div className="cinema-veil" />
        {!quiet && (
          <div className="hero-orbits" aria-hidden>
            <span className="anim-orbit">
              <i />
            </span>
            <span className="anim-orbit anim-spin-reverse" style={{ inset: "18%" }}>
              <i />
            </span>
          </div>
        )}
        <div className="cinema-copy">
          <HeroCopy quiet />
        </div>
        <div className="cinema-featured">
          <WatchFace {...featured.design} brand={site.brand.name} size={180} animate={!quiet} />
          <div>
            <div className="product-line">New model</div>
            <strong>{featured.name}</strong>
            <span>
              {featured.diameter} mm · {featured.material}
            </span>
          </div>
        </div>
        {tier === "poster" && webgl && !failed && (
          <button
            className="hero-enable-3d"
            type="button"
            onClick={() => setForce3d(true)}
            aria-pressed={false}
          >
            <span aria-hidden>◈</span> Enable 3D
            <small>Runs the bench scene on this device</small>
          </button>
        )}
        <button
          className="hero-pause"
          type="button"
          onClick={() => setPaused((value) => !value)}
          aria-pressed={paused || reduceMotion}
        >
          {paused || reduceMotion ? "Play visual" : "Pause visual"}
        </button>
      </section>
    );
  }

  return (
    <section className="stage-track" id="home" ref={trackRef} aria-label="The Meridian, in three dimensions">
      <div className="stage-pin" ref={pinRef}>
        <div className="stage-glow" aria-hidden />
        <div className="stage-host-wrap" aria-busy={!ready} data-cursor="orbit">
          {armed && (
            <Suspense fallback={null}>
              <WatchStage
                design={featured.design}
                quality={quality}
                still={still}
                onReady={() => setReady(true)}
                trackRef={trackRef}
                pinRef={pinRef}
                copyRef={copyRef}
                railRef={railRef}
                onChapter={setChapter}
                onFail={() => setFailed(true)}
              />
            </Suspense>
          )}
          {!loaderGone && <StageLoader still={still} />}
        </div>
        <div className="stage-scrim" aria-hidden />

        <div className="stage-copy" ref={copyRef}>
          <HeroCopy onToggleSound={toggleTone} soundOn={tone !== null} />
        </div>

        <div className={`stage-chapters${chapter >= 1 ? " is-live" : ""}`}>
          {STAGE_CHAPTERS.map((entry) => {
            const active = chapter === Number(entry.index);
            return (
              <div
                key={entry.index}
                className={`stage-chapter${active ? " is-active" : ""}`}
                aria-current={active ? "true" : undefined}
              >
                <span className="stage-chapter-index">{entry.index}</span>
                <strong>{entry.label}</strong>
                <p>{entry.line}</p>
              </div>
            );
          })}
          {chapter > 3 && (
            <div className="stage-chapter stage-chapter-cta is-active">
              <span className="stage-chapter-index">04</span>
              <strong>Your register</strong>
              <p>Case, dial, markers, strap. Compose it, then ask us to build it.</p>
              <MagneticButton to="/compose" variant="ghost">
                Compose yours
              </MagneticButton>
            </div>
          )}
        </div>

        <div className="stage-spec" aria-hidden>
          <dl>
            <div>
              <dt>Model</dt>
              <dd>{featured.name}</dd>
            </div>
            <div>
              <dt>Case</dt>
              <dd>
                {featured.diameter} mm · {featured.material}
              </dd>
            </div>
            <div>
              <dt>Calibre</dt>
              <dd>{featured.movement}</dd>
            </div>
            <div>
              <dt>Price</dt>
              <dd>On request</dd>
            </div>
          </dl>
        </div>

        <div className="stage-rail" ref={railRef} aria-hidden>
          <span />
        </div>
        <div className="stage-hint" aria-hidden>
          Scroll to open it · drag or arrow keys to turn
        </div>
        {still && (
          <button className="stage-motion" type="button" onClick={() => setMotionOn(true)}>
            Enable motion
          </button>
        )}
      </div>
    </section>
  );
}

function HeroCopy({
  quiet = false,
  soundOn,
  onToggleSound,
}: {
  quiet?: boolean;
  soundOn?: boolean;
  onToggleSound?: () => void;
}) {
  return (
    <>
      <div className="eyebrow">{site.hero.eyebrow}</div>
      <h1 className="display">
        <BlurTextReveal as="span" mode="mask" delay={120}>
          {site.hero.title}
        </BlurTextReveal>{" "}
        <BlurTextReveal as="em" mode="mask" delay={120 + site.hero.title.split(/\s+/).length * 60}>
          {site.hero.accent}
        </BlurTextReveal>
      </h1>
      <BlurTextReveal as="p" className="lede" mode="fade" stagger={14} delay={200}>
        {site.hero.body}
      </BlurTextReveal>
      <div className="hero-actions">
        <MagneticButton to={site.hero.primaryCta.href}>{site.hero.primaryCta.label}</MagneticButton>
        <MagneticButton variant="ghost" to={site.hero.secondaryCta.href}>
          {site.hero.secondaryCta.label}
        </MagneticButton>
        {onToggleSound && (
          <button
            className="hero-sound"
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundOn === true}
          >
            {soundOn ? "Sound off" : "Sound on"}
          </button>
        )}
      </div>
      {quiet && <p className="hero-still">Still life, photographed at the bench in Geneva.</p>}
    </>
  );
}
