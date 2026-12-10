import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { WatchDesign } from "../../config/types";
import { reportStage } from "../../lib/stage-load";
import { createFrameGovernor, governedPixelRatio } from "../../lib/frame-governor";
import { cappedPixelRatio } from "../../lib/watch-quality";
import { buildWatchModel, watchClock, type WatchModel } from "../../lib/watch-model";
import {
  clamp01,
  createStudioCamera,
  createStudioRenderer,
  disposeObject,
  easeOutExpo,
  installStudioEnvironment,
  installStudioLights,
  isSoftwareRenderer,
  smoothstep,
  springStep,
  type WatchQuality,
} from "../../lib/watch-studio";

/**
 * The cinematic stage: one renderer, one model, driven entirely by scroll
 * progress held in a ref. Nothing here re-renders React per frame — the copy
 * layer and the progress rail are mutated directly, which is what keeps a
 * five-megapixel canvas at 60fps.
 *
 * On load, before any scrolling, a timed reveal plays: the camera opens in
 * macro on the gold meridian at twelve and pulls back on an overdamped spring
 * to the whole case. Its blend factor also assembles the watch, so the first
 * frames show a finished object rather than scattered parts.
 *
 * Timeline (progress 0 → 1 over the tall track):
 *   0.00 – 0.30  parts converge out of depth into a complete watch
 *   0.30 – 0.46  hold, three-quarter turn
 *   0.46 – 0.76  exploded view: crystal, bezel, dial, calibre separate
 *   0.76 – 1.00  reassembly to a straight portrait, hands sweeping
 */

type Props = {
  design: WatchDesign;
  quality: WatchQuality;
  trackRef: RefObject<HTMLElement | null>;
  pinRef: RefObject<HTMLElement | null>;
  copyRef: RefObject<HTMLElement | null>;
  railRef: RefObject<HTMLDivElement | null>;
  onChapter: (index: number) => void;
  onFail: () => void;
  /** Draw the composed frame once and stop: no loop, no scroll choreography. */
  still?: boolean;
  onReady?: () => void;
};

const CHAPTERS = [0.2, 0.45, 0.68, 0.88];

/** Where each layer sits when the watch is opened up into an exploded view. */
const EXPLODE: Record<"crystal" | "bezel" | "dial" | "hands" | "movement", THREE.Vector3> = {
  crystal: new THREE.Vector3(0, 1.02, 0.5),
  bezel: new THREE.Vector3(0, 0.66, 0.3),
  dial: new THREE.Vector3(0, 0.24, 0.12),
  hands: new THREE.Vector3(0, 0.44, 0.22),
  movement: new THREE.Vector3(0, -0.62, -0.18),
};

export function WatchStage({
  design,
  quality,
  trackRef,
  pinRef,
  copyRef,
  railRef,
  onChapter,
  onFail,
  still = false,
  onReady,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onChapter, onFail, onReady });
  callbacks.current = { onChapter, onFail, onReady };

  useEffect(() => {
    const host = hostRef.current;
    const pin = pinRef.current;
    const track = trackRef.current;
    if (!host || !pin || !track) return;

    // A fresh canvas per mount: StrictMode remounts this effect in development,
    // and a canvas whose context was already disposed cannot host a new one.
    const canvas = document.createElement("canvas");
    canvas.className = "stage-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      `${design.caseMetal} watch, rendered in three dimensions. Drag, or use the left and right arrow keys, to turn it.`,
    );
    // Every pointer gesture on the stage has a keyboard equivalent: the canvas
    // takes focus and the arrow keys turn the case in the same orbit a drag does.
    canvas.tabIndex = 0;
    const onKeyDown = (event: KeyboardEvent) => {
      const step = event.shiftKey ? 0.34 : 0.12;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        pointer.spin += event.key === "ArrowLeft" ? -step : step;
        event.preventDefault();
      }
    };
    canvas.addEventListener("keydown", onKeyDown);
    host.appendChild(canvas);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = createStudioRenderer(canvas, quality);
    } catch {
      canvas.remove();
      callbacks.current.onFail();
      return;
    }

    // A software rasteriser gets the lightest tier: one megapixel, no shadows,
    // fewer lathe segments. On a real GPU the tier the page asked for stands.
    const software = isSoftwareRenderer(renderer);
    const tier: WatchQuality = software ? "low" : quality;

    const scene = new THREE.Scene();
    const camera = createStudioCamera(1);
    const lights = installStudioLights(scene);
    const environment = installStudioEnvironment(renderer, scene, tier);
    reportStage("environment");
    const model: WatchModel = buildWatchModel(design, tier);
    scene.add(model.root);
    reportStage("model");

    // A dark plinth under the case so the watch has something to sit above.
    const plinth = new THREE.Mesh(
      new THREE.CircleGeometry(1.9, 64),
      new THREE.MeshStandardMaterial({
        color: 0x0b0a09,
        roughness: 0.42,
        metalness: 0.4,
        transparent: true,
        opacity: 0.9,
      }),
    );
    plinth.position.z = -0.62;
    scene.add(plinth);

    const layers: Record<keyof typeof EXPLODE, THREE.Object3D> = {
      crystal: model.crystal,
      bezel: model.bezel,
      dial: model.dial,
      hands: model.hands,
      movement: model.movement,
    };

    const progress = { value: 0, smooth: 0 };
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0, dragging: false, spin: 0, startX: 0 };
    let chapter = -1;
    let visible = true;
    let frame = 0;
    let elapsed = 0;
    let last = performance.now();
    // Measured draw cost drives how often we are allowed to draw again.
    let renderCost = 0;
    let renderGap = 0;
    let lastRender = 0;
    let drawn = false;
    let lastState = "";

    // The opening move: macro on the gold meridian, a short beat for the
    // preloader, then a 2.5 s ease-out-expo dolly back to the full case.
    let revealStart = 0;
    const REVEAL_MS = 2500;
    const macroPos = new THREE.Vector3();
    const macroTarget = new THREE.Vector3();
    const meridianWorld = new THREE.Vector3();
    const meridianNormal = new THREE.Vector3();
    const cameraTarget = new THREE.Vector3();
    const crownWorld = new THREE.Vector3();
    const crownNdc = new THREE.Vector3();
    const crown = model.root.getObjectByName("crown");
    const meridian = model.root.getObjectByName("meridian");
    const crownPose = { hover: 0, angle: 0 };
    // A damped spring, not a sine: the case receives small impulses and settles
    // between them, the way a watch does on a bench pad.
    const breath = { value: 0, velocity: 0 };
    let nextBreath = 2.4;
    let baseFov = 32;
    const CROWN_TURN = THREE.MathUtils.degToRad(2);

    const readScroll = () => {
      const rect = track.getBoundingClientRect();
      const range = Math.max(1, rect.height - window.innerHeight);
      progress.value = clamp01(-rect.top / range);
    };

    const governor = createFrameGovernor();

    const resize = () => {
      const width = pin.clientWidth || 1;
      const height = pin.clientHeight || 1;
      // Half resolution on a software rasteriser: a full-size PBR frame there
      // costs more than a second and stalls input, so draw a quarter of the
      // pixels and let the browser scale it up.
      renderer.setPixelRatio(
        governedPixelRatio(
          software ? 0.5 : cappedPixelRatio(tier, window.devicePixelRatio),
          governor.degraded,
        ),
      );
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Portrait screens need a wider field so the strap still fits.
      baseFov = camera.aspect < 0.85 ? 40 : camera.aspect < 1.25 ? 35 : 32;
      camera.fov = baseFov;
      camera.updateProjectionMatrix();
    };

    const onPointerDown = (event: PointerEvent) => {
      pointer.dragging = true;
      pointer.startX = event.clientX;
      canvas.setPointerCapture?.(event.pointerId);
    };
    const onPointerUp = (event: PointerEvent) => {
      pointer.dragging = false;
      canvas.releasePointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (pointer.dragging) {
        pointer.spin += (event.clientX - pointer.startX) * 0.006;
        pointer.startX = event.clientX;
      }
      pointer.targetX = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.targetY = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    const onLeave = () => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { threshold: 0 },
    );
    observer.observe(track);

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) last = performance.now();
    };

    const raf = () => {
      frame = requestAnimationFrame(raf);
      const now = performance.now();
      if (!visible) return;
      // A software rasteriser draws one frame in tens of milliseconds; running
      // the simulation and the DOM writes on every one of those frames leaves
      // the main thread with no slack, and input (a key press, a click) waits.
      // Stepping at 20 Hz keeps the motion smooth and the thread responsive.
      if (software && now - last < 50) return;
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += delta;

      progress.smooth = THREE.MathUtils.damp(progress.smooth, progress.value, 6.5, delta);
      const p = progress.smooth;

      // The copy recedes on the same damped timeline the chapters advance on,
      // so the two never cross-fade in the same column.
      const copy = copyRef.current;
      if (copy) {
        const fade = 1 - smoothstep(0.02, 0.22, p);
        copy.style.setProperty("--stage-fade", `${fade}`);
        copy.classList.toggle("is-dimmed", fade < 0.08);
      }

      pointer.x = THREE.MathUtils.damp(pointer.x, pointer.targetX, 4, delta);
      pointer.y = THREE.MathUtils.damp(pointer.y, pointer.targetY, 4, delta);

      const arrive = smoothstep(0, 0.12, p);
      // The watch opens once, holds for the calibre, then closes again.
      const open = smoothstep(0.14, 0.42, p) * (1 - smoothstep(0.68, 0.9, p));
      // One weighted opening curve. It starts on the first composed frame and
      // runs 2.5 s of ease-out-expo; a software rasteriser opens on the still.
      const revealEase = software || still ? 1 : revealStart ? easeOutExpo((now - revealStart) / REVEAL_MS) : 0;
      const wide = 1 - revealEase;

      // The idle float: impulses through a damped spring, so the case settles
      // with momentum instead of tracking a sine wave.
      if (elapsed > nextBreath) {
        breath.velocity += 0.85;
        nextBreath = elapsed + 3.6;
      }
      springStep(breath, 0, 22, 5.4, delta);
      const breathe = breath.value;

      const scatter = (open + 0.18 * (1 - arrive)) * revealEase;

      for (const key of Object.keys(layers) as (keyof typeof EXPLODE)[]) {
        const layer = layers[key];
        const target = EXPLODE[key];
        layer.position.set(target.x * scatter, target.y * scatter, target.z * scatter);
      }

      // The strap only exists once the case has settled — it never floats apart.
      model.strap.scale.setScalar(0.82 + 0.18 * arrive);
      model.strap.position.z = -0.1 * (1 - arrive);

      model.root.rotation.y =
        -0.58 + p * 1.0 + pointer.spin + pointer.x * 0.16;
      model.root.rotation.x = -0.12 + pointer.y * 0.1 + 0.1 * open + breathe * 0.006;
      model.root.rotation.z = breathe * 0.01;
      model.root.scale.setScalar(0.82 + 0.02 * Math.max(arrive, revealEase));

      const portrait = camera.aspect < 0.9;
      // On wide screens the copy holds the left third, so the watch sits right of centre.
      // On phones the copy owns the lower half, so the watch rides high and small.
      model.root.position.x = portrait ? 0 : 0.45;
      model.root.position.y = (portrait ? 1.35 : 0) + breathe * 0.014;
      const distance =
        (portrait ? 11.2 : 6.4) - arrive * 0.1 + open * (portrait ? 1.8 : 1.4);
      camera.position.set(
        Math.sin(p * 0.8) * 0.45 * (1 - open),
        0.18 + open * 0.18,
        distance,
      );
      cameraTarget.set(0, open * 0.02, 0);

      // Macro on the meridian at twelve, then the dolly back to the case. The
      // camera sits on the dial's own normal, so the macro is a real bench view.
      if (wide > 0.0005 && meridian) {
        model.root.updateMatrixWorld(true);
        meridian.getWorldPosition(meridianWorld);
        meridian.getWorldDirection(meridianNormal);
        macroTarget.copy(meridianWorld);
        macroPos.copy(meridianWorld).addScaledVector(meridianNormal, 0.36);
        macroPos.x += 0.02;
        macroPos.y += 0.03;
        camera.position.lerp(macroPos, wide);
        cameraTarget.lerp(macroTarget, wide);
      }

      // Cursor parallax: the camera travels 2.5% of its distance toward the
      // pointer, so the case reads as an object with depth, not a slide.
      const parallax = distance * 0.025 * (1 - wide * 0.7);
      camera.position.x += pointer.x * parallax;
      camera.position.y -= pointer.y * parallax * 0.72;

      // Near the crown the camera racks in on it and the crown turns two
      // degrees, so the one detail a photograph never shows reads on screen.
      if (crown) {
        crown.getWorldPosition(crownWorld);
        crownNdc.copy(crownWorld).project(camera);
        const crownDistance = Math.hypot(crownNdc.x - pointer.x, crownNdc.y + pointer.y);
        const near = 1 - smoothstep(0.06, 0.2, crownDistance);
        crownPose.hover = THREE.MathUtils.damp(crownPose.hover, near, 6, delta);
        if (crownPose.hover > 0.002) {
          camera.position.z -= 0.55 * crownPose.hover;
          cameraTarget.lerp(crownWorld, 0.3 * crownPose.hover);
        }
        crownPose.angle = THREE.MathUtils.damp(
          crownPose.angle,
          CROWN_TURN * crownPose.hover,
          7,
          delta,
        );
        crown.rotation.x = crownPose.angle;
      }

      // Rack focus: the lens shortens by a touch while the crown is in reach.
      const rackedFov = baseFov - 2.2 * crownPose.hover;
      if (Math.abs(camera.fov - rackedFov) > 0.01) {
        camera.fov = rackedFov;
        camera.updateProjectionMatrix();
      }

      camera.lookAt(cameraTarget);

      lights.key.position.set(2.8 + pointer.x * 1.4, 3.6 - pointer.y * 0.8, 3.4);
      lights.fill.intensity = 0.5 + Math.max(0, pointer.x) * 0.18;
      lights.rim.intensity = 1.3 + open * 0.5;

      model.tick(elapsed);
      watchClock.value = elapsed;
      // Pace the draw to what the device can actually afford. The simulation
      // and the DOM copy above stay per-frame (they are cheap); only the
      // render is throttled, so a software rasteriser cannot starve the
      // compositor while a GPU machine still gets every frame.
      // A frame that would change nothing is not worth drawing. On a software
      // rasteriser the sweeping second is excluded from the signature, so the
      // loop falls idle instead of holding the main thread for a photograph.
      const state = software
        ? `${p.toFixed(4)}|${pointer.x.toFixed(3)}|${pointer.y.toFixed(3)}|${revealEase.toFixed(4)}|${crownPose.hover.toFixed(2)}|${open.toFixed(3)}`
        : "";
      if (now - lastRender >= renderGap && state !== lastState) {
        lastState = state;
        const firstFrame = !drawn;
        if (firstFrame) reportStage("frame");
        const started = performance.now();
        renderer.render(scene, camera);
        const drawMs = performance.now() - started;
        renderCost = renderCost * 0.6 + drawMs * 0.4;
        lastRender = performance.now();
        renderGap = renderCost > 20 ? Math.min(480, renderCost * 3) : 0;
        if (governor.sample(now, drawMs)?.degrade) resize();
        if (firstFrame) {
          // The stage is only revealed once a real frame of the composed watch
          // exists — the loader covers the empty canvas until this line runs.
          drawn = true;
          canvas.classList.add("is-ready");
          reportStage("ready");
          callbacks.current.onReady?.();
          // The opening dolly is timed from a drawn frame, never from mount.
          if (!revealStart) revealStart = performance.now() + 260;
          if (still) {
            cancelAnimationFrame(frame);
            frame = 0;
            return;
          }
        }
      }

      const nextChapter = CHAPTERS.filter((threshold) => p > threshold).length;
      if (nextChapter !== chapter) {
        chapter = nextChapter;
        callbacks.current.onChapter(chapter);
      }
      const rail = progress.value;
      if (railRef.current) railRef.current.style.setProperty("--stage-progress", `${rail * 100}%`);
    };

    resize();
    readScroll();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(pin);

    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", readScroll);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("keydown", onKeyDown);
    canvas.style.touchAction = "pan-y";

    reportStage("engine");
    frame = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", readScroll);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("keydown", onKeyDown);
      disposeObject(scene);
      scene.environment = null;
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [design, quality, pinRef, trackRef, copyRef, railRef, still]);

  return <div ref={hostRef} className="stage-canvas-host" />;
}
