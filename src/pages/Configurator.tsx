import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { site } from "../config/site";
import {
  BASE_PRICE,
  benchStaysStill,
  CONFIRMATION,
  DEFAULT_CONFIG,
  ENGRAVING_LIMIT,
  STEPS,
  caseOption,
  caseOptions,
  configPrice,
  configWeeks,
  compositionLine,
  dialOption,
  dialOptions,
  encodeConfig,
  formatMoney,
  leadLabel,
  markerOption,
  markerOptions,
  normaliseEngraving,
  priceBreakdown,
  readConfig,
  requestPath,
  sharePath,
  shareUrl,
  strapOption,
  strapOptions,
  toDesign,
  type ConfiguratorState,
  type ConfiguratorStepId,
} from "../data/configurator";
import { useMotion } from "../context/MotionContext";
import { qualityTier } from "../lib/watch-quality";
import { scheduleAfterPaint } from "../lib/stage-load";
import { track } from "../lib/analytics";
import { composeMeta, metaForPath } from "../config/seo";
import { applyMeta } from "../lib/seo";
import { ConfiguratorStage, type ConfiguratorStageHandle } from "../components/configurator/ConfiguratorStage";
import { WatchFace } from "../components/watch/WatchFace";
import { StageLoader } from "../components/ui/StageLoader";
import { useStageHandoff } from "../lib/use-stage-handoff";
import { Reveal } from "../components/ui/Reveal";

type OptionRow = {
  id: string;
  label: string;
  price: number;
  note: string;
  swatch: string;
};

const WATCH = site.products.find((product) => product.slug === "horizon-34") ?? site.products[0];

function optionsFor(step: ConfiguratorStepId): OptionRow[] {
  if (step === "case") return caseOptions;
  if (step === "dial") return dialOptions;
  if (step === "markers") return markerOptions;
  return strapOptions;
}

function selectedId(state: ConfiguratorState, step: ConfiguratorStepId) {
  if (step === "case") return state.case;
  if (step === "dial") return state.dial;
  if (step === "markers") return state.markers;
  return state.strap;
}

function isOpeningComposition(state: ConfiguratorState) {
  return (
    state.case === DEFAULT_CONFIG.case &&
    state.dial === DEFAULT_CONFIG.dial &&
    state.markers === DEFAULT_CONFIG.markers &&
    state.strap === DEFAULT_CONFIG.strap &&
    state.engraving === DEFAULT_CONFIG.engraving
  );
}

export function Configurator() {
  const { webgl, memory, reduceMotion, softwareGL, lowPower, cores } = useMotion();
  const quality = useMemo(
    () => (softwareGL ? "low" : qualityTier({ width: window.innerWidth, memory, cores })),
    [softwareGL, memory, cores],
  );
  // A software rasteriser draws this bench on the CPU: a continuous spin there
  // starves the page's own controls, so it settles on a still frame instead.
  // Reduced motion gets the composed still too, with a one-tap opt-in.
  const [motionOn, setMotionOn] = useState(false);
  const still = benchStaysStill({ reduceMotion, softwareGL }) && !motionOn;

  const [state, setState] = useState<ConfiguratorState>(() =>
    typeof window === "undefined" ? DEFAULT_CONFIG : readConfig(window.location.search),
  );
  const [stepIndex, setStepIndex] = useState(0);
  /** Steps the visitor has already answered; only the first answer advances. */
  const answered = useRef(new Set<ConfiguratorStepId>());
  const [status, setStatus] = useState("");
  // A phone that cannot carry the bench gets a drawn dial, not a scene that
  // would crawl: the static fallback is the low-end default, not an error.
  // A software rasteriser counts as low-end — drawing this scene on the CPU
  // blocks the page's own controls for seconds.
  const [failed, setFailed] = useState(!webgl || lowPower || softwareGL);
  const [armed, setArmed] = useState(false);
  const [ready, setReady] = useState(false);
  const loaderGone = useStageHandoff(ready);
  const [fps, setFps] = useState<number | null>(null);
  const [manualLink, setManualLink] = useState("");
  const stage = useRef<ConfiguratorStageHandle>(null);
  const quoteRef = useRef<HTMLDivElement>(null);
  const enteredFromLink = useRef(
    typeof window !== "undefined" &&
      ["c", "case", "dial", "markers", "strap"].some((key) =>
        new URLSearchParams(window.location.search).has(key),
      ),
  );
  const step = STEPS[stepIndex];
  const total = configPrice(state);
  const weeks = configWeeks(state);
  const breakdown = priceBreakdown(state);

  const totalRef = useRef(total);
  totalRef.current = total;

  useEffect(() => {
    track("configurator_viewed", {
      entry: enteredFromLink.current ? "shared_link" : "direct",
      price: total,
    });
    // One exposure per configuration sitting, with the opening numbers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // One step view per arrival at a step, never per option chosen: the funnel
    // counts exposures, and the price is read through the ref at that moment.
    track("configurator_step_view", { step: step.id, index: step.index, price: totalRef.current });
  }, [step.id, step.index]);

  // The composition lives in the URL, so a reload or a pasted link restores it.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.history.replaceState(null, "", sharePath(state));
    }, 320);
    return () => window.clearTimeout(timer);
  }, [state]);

  // A shared composition keeps its own title and description, so the pasted
  // link previews the watch it names. The opening composition keeps /compose's
  // own indexable metadata.
  useEffect(() => {
    applyMeta(isOpeningComposition(state) ? metaForPath("/compose") : composeMeta(state));
  }, [state]);

  // Build the bench after the first paint: the steps and the price are what a
  // visitor reads first, and WebGL must not hold them up.
  useEffect(() => {
    if (failed) return;
    // Build the bench after the first paint: the steps and the price are what
    // a visitor reads first, and WebGL must not hold them up.
    return scheduleAfterPaint(() => setArmed(true));
  }, [failed]);

  const choose = useCallback(
    (stepId: ConfiguratorStepId, id: string) => {
      setState((current) => {
        if (stepId === "case") return { ...current, case: id as ConfiguratorState["case"] };
        if (stepId === "dial") return { ...current, dial: id as ConfiguratorState["dial"] };
        if (stepId === "markers") return { ...current, markers: id as ConfiguratorState["markers"] };
        return { ...current, strap: id as ConfiguratorState["strap"] };
      });
      const option = optionsFor(stepId).find((row) => row.id === id);
      const before = optionsFor(stepId).find((row) => row.id === selectedId(state, stepId))?.price ?? 0;
      track("configurator_option_select", {
        step: stepId,
        option: id,
        price: configPrice(state) - before + (option?.price ?? 0),
        delta: (option?.price ?? 0) - before,
      });
      // Answering a step moves the conversation on, the way an associate would.
      // Coming back to the step to compare finishes does not: once answered, the
      // camera stays put and the visitor can toggle options under one light.
      const index = STEPS.findIndex((row) => row.id === stepId);
      if (index >= 0 && index < STEPS.length - 1 && !answered.current.has(stepId)) {
        answered.current.add(stepId);
        setStepIndex(index + 1);
      }
    },
    [state],
  );

  const onEngraving = (value: string) => {
    const clean = normaliseEngraving(value);
    setState((current) => ({ ...current, engraving: clean }));
  };

  const onEngravingCommit = () => {
    if (!state.engraving.trim()) return;
    track("configurator_engraving_set", { length: state.engraving.trim().length });
  };

  const copyLink = async () => {
    const url = shareUrl(state, window.location.origin);
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Link copied. Paste it anywhere — it restores this composition.");
      setManualLink("");
      track("configurator_share", { method: "link", price: total, code: encodeConfig(state) });
    } catch {
      setManualLink(url);
      setStatus("Link ready. Your browser blocked the clipboard, so the link is below — select and copy it.");
      track("configurator_share", { method: "link_manual", price: total, code: encodeConfig(state) });
    }
  };

  const saveImage = async () => {
    const shot = stage.current?.snapshot() ?? null;
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setStatus("This browser could not draw the image. The link above still works.");
      return;
    }
    try {
      await document.fonts.ready;
    } catch {
      /* system fonts are good enough */
    }

    ctx.fillStyle = "#0e0d0c";
    ctx.fillRect(0, 0, 1200, 630);
    ctx.strokeStyle = "rgba(201,168,108,0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, 1144, 574);

    ctx.fillStyle = "#c9a86c";
    ctx.font = "600 20px 'Outfit', system-ui, sans-serif";
    ctx.fillText("MAISON HORLOGE · GENÈVE · 1924", 72, 108);

    ctx.fillStyle = "#f4efe6";
    ctx.font = "600 62px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText("Horizon 34, composed.", 72, 190);

    ctx.fillStyle = "rgba(244,239,230,0.72)";
    ctx.font = "400 24px 'Outfit', system-ui, sans-serif";
    const line = compositionLine(state);
    ctx.fillText(line.length > 62 ? `${line.slice(0, 59)}…` : line, 72, 244);

    ctx.fillStyle = "#f4efe6";
    ctx.font = "600 46px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText(formatMoney(total), 72, 340);

    ctx.fillStyle = "rgba(244,239,230,0.66)";
    ctx.font = "400 20px 'Outfit', system-ui, sans-serif";
    ctx.fillText(CONFIRMATION, 72, 384);
    ctx.fillText(`Ready in about ${leadLabel(weeks)}`, 72, 414);
    if (state.engraving.trim()) {
      ctx.fillStyle = "#e8d5a3";
      ctx.font = "italic 400 26px 'Cormorant Garamond', Georgia, serif";
      ctx.fillText(`“${state.engraving.trim()}”`, 72, 470);
    }

    ctx.fillStyle = "rgba(244,239,230,0.42)";
    ctx.font = "400 16px 'Outfit', system-ui, sans-serif";
    ctx.fillText(`${window.location.origin.replace(/^https?:\/\//, "")}/compose`, 72, 558);

    if (shot) {
      try {
        const image = new Image();
        image.src = shot;
        await image.decode();
        const box = 520;
        const scale = Math.min(box / image.width, box / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        ctx.drawImage(image, 660 + (box - width) / 2, 60 + (500 - height) / 2, width, height);
      } catch {
        /* the card still reads without the render */
      }
    }

    const link = document.createElement("a");
    link.download = `horloge-${state.case}-${state.dial}-composition.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    setStatus("Image saved. It carries the whole composition and the price.");
    track("configurator_share", { method: "image", price: total, code: encodeConfig(state) });
  };

  const requestLink = requestPath(state, WATCH.slug);

  return (
    <div className="page cfg-page">
      <header className="cfg-hero">
        <div className="eyebrow">Compose yours</div>
        <h1 className="display">
          Horizon 34, <em>composed.</em>
        </h1>
        <p className="lede">
          Five decisions, one watch. The case, the dial, the markers, the strap and the line engraved on the caseback —
          each priced as you choose it, each confirmed by the atelier within two days.
        </p>
        <div className="cfg-hero-meta">
          <span>From {formatMoney(BASE_PRICE)}</span>
          <span aria-hidden="true">·</span>
          <span>Built to order in {leadLabel(weeks)}</span>
          <span aria-hidden="true">·</span>
          <span>192 pieces, this reference</span>
        </div>
      </header>

      <div className="cfg-shell">
        <div className={failed ? "cfg-vitrine cfg-vitrine--still" : "cfg-vitrine"}>
          {failed ? (
            <div className="cfg-fallback">
              <WatchFace {...toDesign(state)} brand={site.brand.name} size={360} />
              <p className="cfg-fallback-note">
                This device cannot run the live bench. Your composition is still priced below — and shown as the dial
                drawing.
              </p>
            </div>
          ) : (
            <>
              {armed && (
                <ConfiguratorStage
                  ref={stage}
                  config={state}
                  step={step.id}
                  quality={quality}
                  still={still}
                  onReady={() => setReady(true)}
                  onFail={() => setFailed(true)}
                  onPerf={setFps}
                />
              )}
              {!loaderGone && <StageLoader still={still} />}
            </>
          )}
          <div className="cfg-vitrine-caption">
            <span className="cfg-shot-label">
              <span>
                {step.index} / 05 · {step.label}
              </span>
              <span className="cfg-metal-name">{caseOption(state.case).label}</span>
              <span className="cfg-shot" key={step.id}>
                Camera · {step.shot}
              </span>
            </span>
            <span className="cfg-hint">{still ? "Still frame" : "Drag, or arrow keys, to turn"}</span>
          </div>
          {reduceMotion && !motionOn ? (
            <button className="cfg-motion" type="button" onClick={() => setMotionOn(true)}>
              Enable motion
            </button>
          ) : null}
          {!failed && !still && fps !== null ? <div className="cfg-perf">{fps} fps</div> : null}
        </div>

        <section className="cfg-panel" aria-label="Composition">
          <ol className="cfg-rail">
            {STEPS.map((entry, index) => {
              const value =
                entry.id === "engraving"
                  ? state.engraving.trim()
                    ? "Engraved"
                    : "None"
                  : optionsFor(entry.id).find((row) => row.id === selectedId(state, entry.id))?.label;
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    className={`cfg-rail-item${index === stepIndex ? " is-current" : ""}${
                      index < stepIndex ? " is-done" : ""
                    }`}
                    aria-current={index === stepIndex ? "step" : undefined}
                    onClick={() => setStepIndex(index)}
                  >
                    <span className="cfg-rail-index">{String(entry.index).padStart(2, "0")}</span>
                    <span className="cfg-rail-label">{entry.label}</span>
                    <span className="cfg-rail-value">{value}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="cfg-step">
            <div className="eyebrow">Step {step.index} of 5</div>
            <h2 id="cfg-step-title" className="cfg-step-title">
              {step.title}
            </h2>
            <p className="cfg-step-lede">{step.lede}</p>

            {step.id === "engraving" ? (
              <div className="cfg-engraving">
                <label htmlFor="cfg-engraving">Engraved line</label>
                <input
                  id="cfg-engraving"
                  type="text"
                  value={state.engraving}
                  maxLength={ENGRAVING_LIMIT}
                  placeholder="A. Mercier, 08.12.26"
                  aria-describedby="cfg-engraving-help"
                  onChange={(event) => onEngraving(event.target.value)}
                  onBlur={onEngravingCommit}
                  autoComplete="off"
                />
                <div className="cfg-engraving-meta" id="cfg-engraving-help">
                  <span>{state.engraving.length}/{ENGRAVING_LIMIT} characters</span>
                  <span>{state.engraving.trim() ? `+ ${formatMoney(420)}` : "No charge, left blank"}</span>
                </div>
                <p className="cfg-engraving-note">
                  Engraved into the caseback between the lugs, filled with rhodium. The watch has turned over —
                  drag it back if you would rather see the dial.
                </p>
              </div>
            ) : (
              <div className="cfg-options" role="radiogroup" aria-labelledby="cfg-step-title">
                {optionsFor(step.id).map((option) => {
                  const selected = selectedId(state, step.id) === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`cfg-option${selected ? " is-selected" : ""}`}
                      onClick={() => choose(step.id, option.id)}
                    >
                      <span className="cfg-swatch" style={{ background: option.swatch }} aria-hidden="true" />
                      <span className="cfg-option-text">
                        <span className="cfg-option-label">{option.label}</span>
                        <span className="cfg-option-note">{option.note}</span>
                      </span>
                      <span className="cfg-option-price">
                        {option.price === 0 ? "Included" : `+ ${formatMoney(option.price)}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="cfg-nav">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
                disabled={stepIndex === 0}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  answered.current.add(step.id);
                  if (stepIndex === STEPS.length - 1) {
                    quoteRef.current?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
                    quoteRef.current?.focus({ preventScroll: true });
                    return;
                  }
                  setStepIndex((index) => index + 1);
                }}
              >
                {stepIndex === STEPS.length - 1 ? "Review composition" : "Continue"}
              </button>
            </div>
          </div>

          <div className="cfg-quote" ref={quoteRef} tabIndex={-1} id="composition">
            <div className="cfg-quote-head">
              <span className="eyebrow">Your composition</span>
              <span className="cfg-quote-total" aria-live="polite">
                {formatMoney(total)}
              </span>
            </div>
            <p className="cfg-quote-line">
              {CONFIRMATION} · ready in about {leadLabel(weeks)}
            </p>
            <dl className="cfg-breakdown">
              {breakdown.rows.map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.amount === 0 ? "—" : formatMoney(row.amount)}</dd>
                </div>
              ))}
            </dl>
            <div className="cfg-actions">
              <button type="button" className="btn" onClick={copyLink}>
                Share this composition
              </button>
              <button type="button" className="btn btn-ghost" onClick={saveImage}>
                Save as image
              </button>
            </div>
            <p className="cfg-share-hint">
              The link names every choice — case, dial, markers, strap, engraving — so a partner or a boutique opens exactly this watch at this price.
            </p>
            <p className="cfg-status" role="status">
              {status}
            </p>
            {manualLink ? (
              <input
                className="cfg-manual-link"
                readOnly
                value={manualLink}
                onFocus={(event) => event.currentTarget.select()}
                aria-label="Link to this composition"
              />
            ) : null}
            <Link
              className="btn btn-primary cfg-request"
              to={requestLink}
              onClick={() =>
                track("configurator_requested", { price: total, weeks, code: encodeConfig(state) })
              }
            >
              Request this composition
            </Link>
            <p className="cfg-fine">
              Nothing is charged here. The atelier confirms the price and the date by email within two days, before a
              single part is cut.
            </p>
          </div>
        </section>
      </div>

      <section className="section cfg-notes">
        <Reveal>
          <div className="section-head">
            <div>
              <div className="eyebrow">How it is made</div>
              <h2 className="display">From this bench to your wrist</h2>
            </div>
            <p>
              {compositionLine(state)}. The case is turned in the atelier and the dial lacquered by hand
              {state.engraving
                ? ", then the caseback engraved to order"
                : ", then finished and cased to order"}{" "}
              — {leadLabel(weeks)} from confirmation.
            </p>
          </div>
        </Reveal>
        <div className="cfg-specs">
          <div>
            <span>Case</span>
            <strong>{caseOption(state.case).label}</strong>
            <p>{caseOption(state.case).note}</p>
          </div>
          <div>
            <span>Dial</span>
            <strong>{dialOption(state.dial).label}</strong>
            <p>{dialOption(state.dial).note}</p>
          </div>
          <div>
            <span>Markers</span>
            <strong>{markerOption(state.markers).label}</strong>
            <p>{markerOption(state.markers).note}</p>
          </div>
          <div>
            <span>Strap</span>
            <strong>{strapOption(state.strap).label}</strong>
            <p>{strapOption(state.strap).note}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
