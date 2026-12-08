import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { motion, useScroll, useTransform } from "framer-motion";
import { getProduct, site } from "../../config/site";
import { useMotion } from "../../context/MotionContext";
import { startRoomTone, type RoomTone } from "../../lib/room-tone";
import { qualityFor } from "../../lib/watch-quality";
import { MagneticButton } from "../ui/MagneticButton";
import { Picture } from "../ui/Picture";
import { WatchFace } from "../watch/WatchFace";
import { ParticleField } from "../motion/ParticleField";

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
  const { reduceMotion, canParallax, webgl, saveData, narrow, memory } = useMotion();
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [chapter, setChapter] = useState(0);
  const [tone, setTone] = useState<RoomTone | null>(null);

  const trackRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  const quiet = reduceMotion || paused || !canParallax;
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 720], [0, quiet ? 0 : 160]);
  const scale = useTransform(scrollY, [0, 720], [1, quiet ? 1 : 1.08]);
  const cinematic = webgl && !reduceMotion && !saveData && !failed;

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
        {!quiet && <ParticleField />}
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
        <Suspense fallback={null}>
          <WatchStage
            design={featured.design}
            quality={qualityFor(narrow, memory)}
            trackRef={trackRef}
            pinRef={pinRef}
            copyRef={copyRef}
            railRef={railRef}
            onChapter={setChapter}
            onFail={() => setFailed(true)}
          />
        </Suspense>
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
          <div className={`stage-chapter stage-chapter-cta${chapter > 3 ? " is-active" : ""}`}>
            <span className="stage-chapter-index">04</span>
            <strong>Your register</strong>
            <p>Case, dial, markers, strap. Compose it, then ask us to build it.</p>
            <MagneticButton to="/finder" variant="ghost">
              Compose yours
            </MagneticButton>
          </div>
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
          Scroll to open it · drag to turn
        </div>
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
        {site.hero.title} <em>{site.hero.accent}</em>
      </h1>
      <p className="lede">{site.hero.body}</p>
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
