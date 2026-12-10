import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { WatchDesign } from "../../config/types";
import {
  buildWatchModel,
  watchClock,
  type WatchModel,
} from "../../lib/watch-model";
import {
  createStudioCamera,
  createStudioRenderer,
  disposeObject,
  installStudioEnvironment,
  installStudioLights,
  isSoftwareRenderer,
  type WatchQuality,
} from "../../lib/watch-studio";
import {
  sampleKeyframes,
  type CameraKey,
  type CameraPath,
  type Vec3,
} from "../../lib/journey";
import { EXPLODED_PARTS, leaderOpacityAt, lightStateAt, pathsFor } from "../../lib/journey";
import { story } from "../../lib/story-state";
import { reportStage } from "../../lib/stage-load";
import { createFrameGovernor, governedPixelRatio } from "../../lib/frame-governor";
import { cappedPixelRatio } from "../../lib/watch-quality";

/**
 * The bench.
 *
 * One scene lives for the whole page. The scrollbar moves `story.value`; this
 * loop samples the four-act camera path at that number and writes the camera,
 * the exploded offsets and the light rig from the same pose, so the watch never
 * jumps between acts — it travels.
 */

const EXPLODE: Record<"crystal" | "bezel" | "dial" | "hands" | "movement", Vec3> = {
  crystal: [0, 1.02, 0.5],
  bezel: [0, 0.66, 0.3],
  dial: [0, 0.24, 0.12],
  hands: [0, 0.44, 0.22],
  movement: [0, -0.62, -0.18],
};

const GUILLOCHE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * The engraving behind the watch. Two crossing sine families produce the moiré
 * of a hand-turned guilloché dial; it drifts on its own clock and washes across
 * the frame as the camera moves, so the background breathes with the scroll.
 */
const GUILLOCHE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uInk;
  uniform vec3 uGold;
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    p.x *= 1.15;
    float r = length(p);
    float a = atan(p.y, p.x);

    float rings = 0.5 + 0.5 * sin(r * 240.0 - uTime * 0.45);
    float wave = 0.5 + 0.5 * sin(a * 14.0 + r * 26.0 + uTime * 0.22);
    float field = smoothstep(0.42, 0.98, rings * 0.72 + wave * 0.34);
    float vignette = smoothstep(1.5, 0.2, r);
    float alpha = field * vignette * uOpacity;

    vec3 colour = mix(uInk, uGold, 0.45 + 0.55 * field);
    gl_FragColor = vec4(colour, alpha * 0.5);
  }
`;

type Props = {
  design: WatchDesign;
  quality: WatchQuality;
  pinRef: React.RefObject<HTMLDivElement | null>;
  /** The HTML overlay of Act II's leaders; this stage places each one. */
  leadersRef?: React.RefObject<HTMLDivElement | null>;
  still?: boolean;
  onFail: () => void;
  onReady: () => void;
};

const resolvePivot = (key: CameraKey, balance: THREE.Vector3): Vec3 =>
  key.anchor === "balance" ? [balance.x, balance.y, balance.z] : [0, 0, 0];

const offsetKey = (key: CameraKey, pivot: Vec3): CameraKey => ({
  ...key,
  position: [key.position[0] + pivot[0], key.position[1] + pivot[1], key.position[2] + pivot[2]],
  target: [key.target[0] + pivot[0], key.target[1] + pivot[1], key.target[2] + pivot[2]],
});

export function JourneyStage({
  design,
  quality,
  pinRef,
  leadersRef,
  still = false,
  onFail,
  onReady,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onFail, onReady });
  callbacks.current = { onFail, onReady };

  useEffect(() => {
    const host = hostRef.current;
    const pin = pinRef.current;
    if (!host || !pin) return;

    const canvas = document.createElement("canvas");
    canvas.className = "journey-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      `${design.caseMetal} watch on the bench, rendered in three dimensions. Use the left and right arrow keys to turn it; the story below describes each view in words.`,
    );
    canvas.tabIndex = 0;

    let userSpin = 0;
    let userSpinTarget = 0;
    const onKeyDown = (event: KeyboardEvent) => {
      const step = event.shiftKey ? 0.34 : 0.12;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        userSpinTarget += event.key === "ArrowLeft" ? -step : step;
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

    // Bench surface: a dark disc the case sits on, catching the rim light.
    const bench = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 72),
      new THREE.MeshStandardMaterial({
        color: 0x0c0b0a,
        roughness: 0.62,
        metalness: 0.28,
      }),
    );
    bench.position.z = -0.66;
    scene.add(bench);

    const layers: Record<keyof typeof EXPLODE, THREE.Object3D> = {
      crystal: model.crystal,
      bezel: model.bezel,
      dial: model.dial,
      hands: model.hands,
      movement: model.movement,
    };

    // The balance is the anchor for Act III. Its position is read from the live
    // model rather than guessed, so a change to the calibre moves the macro too.
    const balanceObject = model.root.getObjectByName("balance") ?? model.movement;
    const balanceWorld = new THREE.Vector3();
    const balanceLocal = new THREE.Vector3();
    model.root.updateMatrixWorld(true);
    balanceObject.getWorldPosition(balanceWorld);
    balanceLocal.copy(model.root.worldToLocal(balanceWorld.clone()));

    // Guilloché field: a full-frame quad parented to the camera, drawn only on
    // hardware that can afford a fragment shader of this size.
    let guilloche: THREE.Mesh | null = null;
    let guillocheMaterial: THREE.ShaderMaterial | null = null;
    if (!software) {
      guillocheMaterial = new THREE.ShaderMaterial({
        vertexShader: GUILLOCHE_VERT,
        fragmentShader: GUILLOCHE_FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0.5 },
          uInk: { value: new THREE.Color(0x161412) },
          uGold: { value: new THREE.Color(0xc9a227) },
        },
      });
      guilloche = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), guillocheMaterial);
      guilloche.position.z = -2.4;
      guilloche.renderOrder = -1;
      camera.add(guilloche);
      scene.add(camera);
    }

    const pointer = {
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      dragging: false,
      startX: 0,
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
        userSpinTarget += (event.clientX - pointer.startX) * 0.006;
        pointer.startX = event.clientX;
      }
      pointer.targetX = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.targetY = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    const onLeave = () => {
      pointer.targetX = 0;
      pointer.targetY = 0;
    };

    let visible = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { threshold: 0 },
    );
    observer.observe(pin);

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) last = performance.now();
    };

    let frame = 0;
    let elapsed = 0;
    let last = performance.now();
    let progress = 0;
    let drawn = false;
    let renderCost = 0;
    let renderGap = 0;
    let lastRender = 0;
    let lastState = "";
    let lastDrawnAct = -1;
    let pathKind = story.path;
    let path: CameraPath = pathsFor(pathKind);
    let resolvedPath: CameraPath = path.map((entry) =>
      offsetKey(entry, resolvePivot(entry, balanceLocal)),
    );

    const resolvedKey = (value: number) => sampleKeyframes(resolvedPath, value);

    const cameraPosition = new THREE.Vector3();
    const cameraTarget = new THREE.Vector3();
    const orbit = new THREE.Quaternion();
    const euler = new THREE.Euler();

    // Act II's leaders: one hairline and one line of spec per part, placed by
    // projecting the part itself into the frame. It is the object that draws
    // the diagram; the overlay only carries the type.
    const leadersHost = leadersRef?.current ?? null;
    const leadersById = new Map<string, HTMLElement>();
    if (leadersHost) {
      for (const part of EXPLODED_PARTS) {
        const el = leadersHost.querySelector<HTMLElement>(`[data-part="${part.id}"]`);
        if (el) leadersById.set(part.id, el);
      }
    }
    const partWorld = new THREE.Vector3();
    const projected = new THREE.Vector3();
    // Whether the overlay is a projected leader or a key, decided by width.
    let keyLeaders = pin.clientWidth < 1024;

    const updateLeaders = (pose: CameraKey) => {
      if (!leadersHost) return;
      const opacity = still ? 0 : leaderOpacityAt(pose.at);
      const live = opacity > 0.001;
      leadersHost.style.opacity = opacity.toFixed(3);
      // Hidden means hidden: an opacity-0 label still occupies a box, and a
      // leader that is not being drawn must not be measured or found at all.
      leadersHost.style.visibility = live ? "visible" : "hidden";
      leadersHost.classList.toggle("is-live", live);
      if (!live) return;
      // Under 1024px the copy column is wide enough to sit under any label
      // projected onto a part, so the same overlay reads as a key at the head of
      // the stage instead — same dot, same hairline, same one line of spec, laid
      // out by CSS; the stage only decides whether it is on screen.
      if (keyLeaders) {
        if (leadersHost.dataset.placed === "1") {
          for (const el of leadersById.values()) {
            el.style.transform = "";
            el.style.visibility = "";
          }
          delete leadersHost.dataset.placed;
        }
        return;
      }
      leadersHost.dataset.placed = "1";
      const width = pin.clientWidth || 1;
      const height = pin.clientHeight || 1;
      for (const part of EXPLODED_PARTS) {
        const el = leadersById.get(part.id);
        if (!el) continue;
        layers[part.id].getWorldPosition(partWorld);
        projected.copy(partWorld).project(camera);
        if (projected.z > 1 || projected.z < -1) {
          el.style.visibility = "hidden";
          continue;
        }
        const x = Math.min(width - 8, Math.max(8, (projected.x * 0.5 + 0.5) * width));
        const y = Math.min(height - 12, Math.max(12, (-projected.y * 0.5 + 0.5) * height));
        el.style.visibility = "visible";
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        // A leader always runs toward the room it has: right on the left half of
        // the frame, left on the right half.
        el.classList.toggle("is-flipped", x > width * 0.56);
      }
    };

    // Resolution is the first thing given up when a frame runs long; the model's
    // own tier was chosen once, at mount, and does not change under the user.
    const governor = createFrameGovernor();

    const resize = () => {
      const width = pin.clientWidth || 1;
      const height = pin.clientHeight || 1;
      keyLeaders = width < 1024;
      renderer.setPixelRatio(
        governedPixelRatio(
          software ? 0.5 : cappedPixelRatio(tier, window.devicePixelRatio),
          governor.degraded,
        ),
      );
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (guilloche) {
        // A backdrop quad that exactly covers the frame at its fixed depth.
        const distance = 2.4;
        const heightAtDepth = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * distance;
        const widthAtDepth = heightAtDepth * camera.aspect;
        guilloche.scale.set((widthAtDepth / 2) * 1.15, (heightAtDepth / 2) * 1.15, 1);
      }
    };

    const applyPose = (pose: CameraKey) => {
      // The orbit is the camera's, not the watch's: the case stays square to the
      // bench while the lens walks around it, which is how the exploded plates
      // read as depth rather than as a spinning prop.
      euler.set(pose.tilt * 0.35, pose.spin, 0);
      orbit.setFromEuler(euler);

      cameraPosition.set(pose.position[0], pose.position[1], pose.position[2]);
      cameraTarget.set(pose.target[0], pose.target[1], pose.target[2]);

      const distance = cameraPosition.distanceTo(cameraTarget);
      // A 2.5% parallax toward the pointer: felt, not noticed.
      const sway = Math.min(0.025, 0.035 / Math.max(distance, 0.4));
      cameraPosition.x += pointer.x * distance * sway;
      cameraPosition.y -= pointer.y * distance * sway;

      cameraPosition.applyQuaternion(orbit);
      cameraTarget.applyQuaternion(orbit);

      camera.position.copy(cameraPosition);
      camera.lookAt(cameraTarget);
      if (Math.abs(camera.fov - pose.fov) > 0.001) {
        camera.fov = pose.fov;
        camera.updateProjectionMatrix();
        if (guilloche && guillocheMaterial) {
          const heightAtDepth = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2.4;
          const widthAtDepth = heightAtDepth * camera.aspect;
          guilloche.scale.set((widthAtDepth / 2) * 1.15, (heightAtDepth / 2) * 1.15, 1);
        }
      }

      for (const name of Object.keys(EXPLODE) as (keyof typeof EXPLODE)[]) {
        const target = EXPLODE[name];
        layers[name].position.set(
          target[0] * pose.explode,
          target[1] * pose.explode,
          target[2] * pose.explode,
        );
      }

      model.root.rotation.set(pose.tilt * 0.4, 0, 0);

      // Lighting is sampled from the same progress as the camera, not switched
      // when an act begins: the macro is lit tight, the measure broad and flat,
      // the escapement sculpted by its rim, the inheritance warm for the sweep.
      // No damping here — dragging the scrollbar back must relight backwards.
      const light = lightStateAt(pose.at);
      lights.key.intensity = light.key;
      lights.fill.intensity = light.fill;
      lights.rim.intensity = light.rim;
      lights.key.position.set(
        -2.8 + pose.sweep * 6.2 + pointer.x * 1.1,
        3.6 - pointer.y * 0.6,
        3.4,
      );

      if (guillocheMaterial) {
        guillocheMaterial.uniforms.uOpacity.value = pose.guilloche;
      }
    };

    const raf = () => {
      frame = requestAnimationFrame(raf);
      const now = performance.now();
      if (!visible) return;
      // A software rasteriser draws per act (see below), so it can keep the
      // cheap per-frame work on a slower clock without ever going idle.
      if (software && now - last < 50) return;
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += delta;

      if (story.path !== pathKind) {
        pathKind = story.path;
        path = pathsFor(pathKind);
        resolvedPath = path.map((entry) => offsetKey(entry, resolvePivot(entry, balanceLocal)));
      }

      // The scrub already has its own settle; a short damp on top keeps the
      // camera from twitching on a trackpad flick.
      progress = THREE.MathUtils.damp(progress, story.value, 8, delta);
      const pose = resolvedKey(progress);

      pointer.x = THREE.MathUtils.damp(pointer.x, pointer.targetX, 4, delta);
      pointer.y = THREE.MathUtils.damp(pointer.y, pointer.targetY, 4, delta);
      userSpin = THREE.MathUtils.damp(userSpin, userSpinTarget, 5, delta);
      applyPose(userSpin === 0 ? pose : { ...pose, spin: pose.spin + userSpin });

      model.tick(elapsed);
      watchClock.value = elapsed;
      if (guillocheMaterial) guillocheMaterial.uniforms.uTime.value = elapsed;
      model.root.updateMatrixWorld();
      updateLeaders(pose);

      // On a software rasteriser a full-frame draw costs the scroll its frames.
      // It gets one composed still per act instead — the camera still travels,
      // the copy still scrubs, and the scrollbar stays responsive.
      if (software && drawn && story.act === lastDrawnAct) return;
      lastDrawnAct = story.act;

      const state = `${progress.toFixed(4)}|${pointer.x.toFixed(3)}|${pointer.y.toFixed(3)}|${userSpin.toFixed(3)}|${pose.explode.toFixed(3)}`;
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
        // The governor sees the draw cost, not the throttled wall clock: a stage
        // that keeps up by skipping frames is still a stage drawing slowly.
        if (governor.sample(now, drawMs)?.degrade) resize();
        if (firstFrame) {
          drawn = true;
          canvas.classList.add("is-ready");
          reportStage("ready");
          callbacks.current.onReady();
          if (still) {
            cancelAnimationFrame(frame);
            frame = 0;
            return;
          }
        }
      }
    };

    resize();
    // A still frame sits at the end of the story: the still life on the bench.
    if (still) progress = 1;
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(pin);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.style.touchAction = "pan-y";

    if (still) {
      // One composed frame, no loop: reduced motion gets the still life itself.
      applyPose(resolvedKey(1));
      model.tick(elapsed);
      renderer.render(scene, camera);
      reportStage("frame");
      reportStage("ready");
      canvas.classList.add("is-ready");
      callbacks.current.onReady();
    } else {
      reportStage("engine");
      frame = requestAnimationFrame(raf);
    }

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("keydown", onKeyDown);
      if (guilloche) {
        camera.remove(guilloche);
        guilloche.geometry.dispose();
        guillocheMaterial?.dispose();
      }
      disposeObject(scene);
      scene.environment = null;
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, [design, quality, pinRef, still]);

  return <div ref={hostRef} className="journey-canvas-host" data-cursor="orbit" />;
}
