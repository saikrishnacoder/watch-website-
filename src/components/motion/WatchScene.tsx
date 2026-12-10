import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { WatchDesign } from "../../config/types";
import { buildWatchModel, type WatchModel } from "../../lib/watch-model";
import { cappedPixelRatio } from "../../lib/watch-quality";
import { createFrameGovernor, governedPixelRatio } from "../../lib/frame-governor";
import {
  createStudioCamera,
  createStudioRenderer,
  disposeObject,
  installStudioEnvironment,
  installStudioLights,
  qualityFor,
  type WatchQuality,
} from "../../lib/watch-studio";

/**
 * The piece in the round: the same model as the opening stage, framed for a
 * configurator. Drag to turn it; it drifts slowly when left alone.
 */

type WatchSceneProps = {
  design: WatchDesign;
  paused?: boolean;
  className?: string;
};

export default function WatchScene({ design, paused = false, className = "" }: WatchSceneProps) {
  const canvasHost = useRef<HTMLDivElement>(null);
  const quality = useRef<WatchQuality>(
    qualityFor(
      window.innerWidth < 720,
      (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    ),
  );

  useEffect(() => {
    const host = canvasHost.current;
    if (!host) return;

    const canvas = document.createElement("canvas");
    canvas.className = "watch-scene-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      `${design.caseMetal} case, ${design.dial} dial, ${design.strap} strap, rendered in three dimensions. Drag to turn it.`,
    );
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = createStudioCamera(1);
    camera.position.set(0.15, 0.3, 4.6);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = createStudioRenderer(canvas, quality.current);
    } catch {
      canvas.remove();
      return;
    }
    const environment = installStudioEnvironment(renderer, scene, quality.current);
    const lights = installStudioLights(scene);
    lights.key.intensity = 1.7;

    let model: WatchModel | null = buildWatchModel(design, quality.current);
    scene.add(model.root);

    let frame = 0;
    let dragging = false;
    let lastX = 0;
    let velocity = 0;
    let spin = 0;
    let elapsed = 0;
    let last = performance.now();
    let visible = true;
    const governor = createFrameGovernor();

    const resize = () => {
      const width = canvas.clientWidth || 480;
      const height = canvas.clientHeight || 480;
      renderer.setPixelRatio(
        governedPixelRatio(
          cappedPixelRatio(quality.current, window.devicePixelRatio),
          governor.degraded,
        ),
      );
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = width / height < 0.9 ? 38 : 32;
      camera.updateProjectionMatrix();
    };

    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("is-grabbing");
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const delta = (event.clientX - lastX) * 0.009;
      spin += delta;
      velocity = delta;
      lastX = event.clientX;
    };
    const onPointerUp = (event: PointerEvent) => {
      dragging = false;
      canvas.releasePointerCapture?.(event.pointerId);
      canvas.classList.remove("is-grabbing");
    };

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(canvas);

    const tick = () => {
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible || paused) return;
      elapsed += delta;

      if (!dragging) {
        velocity *= 0.94;
        spin += velocity + delta * 0.16;
      }

      const root = model?.root;
      if (root) {
        root.rotation.y = spin;
        root.rotation.x = -0.1 + Math.sin(elapsed * 0.4) * 0.04;
        model?.tick(elapsed);
      }
      const drawStart = performance.now();
      renderer.render(scene, camera);
      if (governor.sample(drawStart, performance.now() - drawStart)?.degrade) resize();
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      if (model) {
        scene.remove(model.root);
        disposeObject(model.root);
        model = null;
      }
      disposeObject(scene);
      scene.environment = null;
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [design, paused]);

  return <div ref={canvasHost} className={`watch-scene ${className}`.trim()} />;
}
