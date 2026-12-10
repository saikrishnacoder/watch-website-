import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import type { ConfiguratorState, ConfiguratorStepId } from "../../data/configurator";
import { reportStage } from "../../lib/stage-load";
import { cappedPixelRatio } from "../../lib/watch-quality";
import { buildConfiguratorModel, CONFIGURATOR_VIEWS, type ConfiguratorModel } from "../../lib/watch-model";
import {
  createStudioCamera,
  createStudioRenderer,
  damp,
  disposeObject,
  installStudioEnvironment,
  installStudioLights,
  isSoftwareRenderer,
  QUALITY,
  type WatchQuality,
} from "../../lib/watch-studio";

export type ConfiguratorStageHandle = {
  /** The current frame as a PNG data URL, or null before the first render. */
  snapshot: () => string | null;
};

type Props = {
  config: ConfiguratorState;
  step: ConfiguratorStepId;
  quality: WatchQuality;
  still: boolean;
  onReady?: () => void;
  onFail?: () => void;
  onPerf?: (fps: number) => void;
};

/**
 * The configurator's vitrine. One renderer, one model, one rAF loop: an option
 * change calls `apply` on the live model and a step change retargets a damped
 * camera, so nothing is rebuilt between choices.
 *
 * Two budgets are enforced here rather than hoped for: the pixel ratio never
 * exceeds 2, and if frames run long the resolution drops a step once. With
 * reduced motion the loop settles on a still frame and stops.
 */
export const ConfiguratorStage = forwardRef<ConfiguratorStageHandle, Props>(function ConfiguratorStage(
  { config, step, quality, still, onReady, onFail, onPerf },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<ConfiguratorModel | null>(null);
  const configRef = useRef(config);
  const stepRef = useRef(step);
  const stillRef = useRef(still);
  const wakeRef = useRef<() => void>(() => {});
  const focusRef = useRef<(next: ConfiguratorStepId) => void>(() => {});
  const onReadyRef = useRef(onReady);
  const onFailRef = useRef(onFail);
  const onPerfRef = useRef(onPerf);

  configRef.current = config;
  stepRef.current = step;
  stillRef.current = still;
  onReadyRef.current = onReady;
  onFailRef.current = onFail;
  onPerfRef.current = onPerf;

  useImperativeHandle(ref, () => ({
    snapshot: () => {
      const canvas = canvasRef.current;
      if (!canvas || canvas.width === 0) return null;
      try {
        return canvas.toDataURL("image/png");
      } catch {
        return null;
      }
    },
  }));

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    // A fresh canvas per mount: in development StrictMode remounts this effect,
    // and a canvas whose context was already disposed cannot host a new one.
    const canvas = document.createElement("canvas");
    canvas.className = "cfg-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "The watch you are composing, turning slowly on a dark bench");
    wrap.appendChild(canvas);
    canvasRef.current = canvas;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = createStudioRenderer(canvas, quality, { preserveDrawingBuffer: true });
    } catch {
      canvas.remove();
      onFailRef.current?.();
      return;
    }
    reportStage("engine");

    // The pixel-ratio ceiling this renderer is allowed. A software rasteriser
    // draws at half resolution; everything else at the tier's cap.
    const dprCap = isSoftwareRenderer(renderer) ? 0.5 : QUALITY[quality].dpr;

    const scene = new THREE.Scene();
    const camera = createStudioCamera(1);
    installStudioEnvironment(renderer, scene, quality);
    installStudioLights(scene);
    reportStage("environment");

    let model: ConfiguratorModel;
    try {
      model = buildConfiguratorModel(quality);
    } catch {
      onFailRef.current?.();
      renderer.dispose();
      return;
    }
    reportStage("model");
    modelRef.current = model;
    model.apply(configRef.current);
    scene.add(model.root);
    if (stillRef.current) model.root.rotation.y = CONFIGURATOR_VIEWS[stepRef.current].spin;

    const opening = CONFIGURATOR_VIEWS[stepRef.current];
    const targetPosition = new THREE.Vector3(...opening.position);
    const targetLook = new THREE.Vector3(...opening.target);
    const currentLook = targetLook.clone();
    // On a still bench (reduced motion, software rasteriser) the camera opens on
    // its mark: a damped fly-in would cost a second of CPU per frame for nothing.
    const openingScale = stillRef.current ? 1 : 1.7;
    camera.position.set(
      opening.position[0] * openingScale,
      opening.position[1] * openingScale,
      opening.position[2] * openingScale,
    );
    let spinTarget = opening.spin;
    let dragSpin = 0;

    // Keyboard parity for the drag: the canvas takes focus and the arrow keys
    // orbit the case in the same increments a pointer drag produces.
    canvas.tabIndex = 0;
    const onKeyDown = (event: KeyboardEvent) => {
      const stepBy = event.shiftKey ? 0.4 : 0.16;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      dragSpin += event.key === "ArrowLeft" ? -stepBy : stepBy;
      event.preventDefault();
      wake();
    };
    canvas.addEventListener("keydown", onKeyDown);

    let downgraded = false;
    const measure = () => {
      const width = wrap.clientWidth || 1;
      const height = wrap.clientHeight || 1;
      // The cap is re-applied on every resize, not only at creation: dragging
      // the window to another monitor or changing zoom moves devicePixelRatio,
      // and a ratio fixed at mount would quietly drift past the budget.
      renderer.setPixelRatio(
        downgraded
          ? Math.min(1, dprCap)
          : cappedPixelRatio(quality, window.devicePixelRatio),
      );
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      return width / height;
    };
    let aspect = measure();
    const fitFor = () => (aspect >= 1 ? 1 : 1 + (1 - aspect) * 0.72);

    let raf = 0;
    let running = false;
    let disposed = false;
    let onscreen = true;
    let lastTime = performance.now();
    let frames = 0;
    let windowStart = performance.now();
    let slowFrames = 0;

    const renderOnce = (now: number) => {
      const elapsed = (now - lastTime) / 1000;
      // A rAF timestamp can be older than the performance.now() taken in wake(),
      // and a negative dt makes exponential damping diverge. Clamp to real time.
      const delta = elapsed > 0 ? Math.min(0.05, elapsed) : 0.016;
      lastTime = now;
      const fit = fitFor();
      camera.position.x = damp(camera.position.x, targetPosition.x, 5, delta);
      camera.position.y = damp(camera.position.y, targetPosition.y, 5, delta);
      camera.position.z = damp(camera.position.z, targetPosition.z * fit, 5, delta);
      currentLook.x = damp(currentLook.x, targetLook.x, 6, delta);
      currentLook.y = damp(currentLook.y, targetLook.y, 6, delta);
      currentLook.z = damp(currentLook.z, targetLook.z, 6, delta);
      camera.lookAt(currentLook);
      model.root.rotation.y = damp(model.root.rotation.y, spinTarget + dragSpin, 4.2, delta);
      model.tick(now / 1000);
      renderer.render(scene, camera);
    };

    const settled = () =>
      Math.abs(camera.position.z - targetPosition.z * fitFor()) < 0.012 &&
      Math.abs(model.root.rotation.y - (spinTarget + dragSpin)) < 0.005;

    const loop = (now: number) => {
      const started = now;
      renderOnce(now);
      frames += 1;
      if (now - started > 26) slowFrames += 1;
      if (now - windowStart >= 1000) {
        const fps = Math.round((frames * 1000) / (now - windowStart));
        onPerfRef.current?.(fps);
        if (!downgraded && slowFrames > 18 && fps < 48) {
          downgraded = true;
          measure();
        }
        frames = 0;
        slowFrames = 0;
        windowStart = now;
      }
      if (stillRef.current && settled()) {
        running = false;
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(loop);
    };

    const wake = () => {
      if (disposed || running || !onscreen) return;
      running = true;
      lastTime = performance.now();
      raf = requestAnimationFrame(loop);
    };
    wakeRef.current = wake;

    focusRef.current = (next) => {
      const view = CONFIGURATOR_VIEWS[next];
      targetPosition.set(...view.position);
      targetLook.set(...view.target);
      spinTarget = view.spin;
      dragSpin = 0;
      if (stillRef.current) {
        // Snap on a still bench: one frame per step instead of a damped flight.
        const fit = fitFor();
        camera.position.set(targetPosition.x, targetPosition.y, targetPosition.z * fit);
        currentLook.copy(targetLook);
        model.root.rotation.y = spinTarget;
        camera.lookAt(currentLook);
      }
      wake();
    };

    renderOnce(performance.now());
    canvas.classList.add("is-ready");
    reportStage("frame");
    reportStage("ready");
    onReadyRef.current?.();

    const resize = new ResizeObserver(() => {
      aspect = measure();
      wake();
    });
    resize.observe(wrap);

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else {
        wake();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Offscreen or hidden: not one frame. The bench is a sales tool, and a
    // configurator that keeps drawing below the fold spends the phone's battery
    // on a canvas nobody is looking at.
    const onscreenObserver = new IntersectionObserver(
      (entries) => {
        onscreen = entries.some((entry) => entry.isIntersecting);
        if (onscreen) wake();
        else {
          running = false;
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "120px" },
    );
    onscreenObserver.observe(wrap);

    // Turning the watch by hand; a step change resets the manual offset.
    let dragging = false;
    let dragFrom = 0;
    let spinFrom = 0;
    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      dragFrom = event.clientX;
      spinFrom = dragSpin;
      canvas.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      dragSpin = THREE.MathUtils.clamp(spinFrom + (event.clientX - dragFrom) / 240, -1.15, 1.15);
      wake();
    };
    const onPointerUp = (event: PointerEvent) => {
      dragging = false;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    wake();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      resize.disconnect();
      onscreenObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("keydown", onKeyDown);
      scene.remove(model.root);
      model.dispose();
      modelRef.current = null;
      disposeObject(scene);
      renderer.dispose();
      canvasRef.current = null;
      canvas.remove();
      wakeRef.current = () => {};
      focusRef.current = () => {};
    };
  }, [quality]);

  useEffect(() => {
    modelRef.current?.apply(config);
    wakeRef.current();
  }, [config]);

  useEffect(() => {
    focusRef.current(step);
  }, [step]);

  return <div className="cfg-stage" ref={wrapRef} data-cursor="plus" />;
});
