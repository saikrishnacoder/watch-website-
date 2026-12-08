import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { QUALITY, type WatchQuality } from "./watch-quality";

export { QUALITY, qualityFor } from "./watch-quality";
export type { WatchQuality };

/**
 * Shared rendering rig for every 3D watch on the site: one quality vocabulary,
 * one studio environment, one light rig, one dispose path. Models live in
 * `watch-model.ts`; this module never builds geometry.
 */

/**
 * Software rasterisers (SwiftShader in headless Chromium, llvmpipe on a
 * driverless Linux box) cannot hold a five-megapixel physically based frame:
 * one draw can take longer than a second and starve the compositor. Detect
 * them so the stage can drop resolution and pace itself instead.
 */
export function isSoftwareRenderer(renderer: THREE.WebGLRenderer) {
  try {
    const gl = renderer.getContext();
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info
      ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? "")
      : String(gl.getParameter(gl.RENDERER) ?? "");
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

export function createStudioRenderer(
  canvas: HTMLCanvasElement,
  quality: WatchQuality,
  options: { preserveDrawingBuffer?: boolean } = {},
) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality !== "low",
    alpha: true,
    powerPreference: "high-performance",
    stencil: false,
    preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
  });
  const software = isSoftwareRenderer(renderer);
  // Never above 2, which is the device pixel ratio ceiling the 3D budget allows.
  renderer.setPixelRatio(
    software ? 0.5 : Math.min(window.devicePixelRatio || 1, 2, QUALITY[quality].dpr),
  );
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearAlpha(0);
  return renderer;
}

/**
 * RoomEnvironment gives physically plausible soft studio reflections. Two
 * extra area-ish lights then do the work of a bench: a warm key from the
 * upper right, a cool rim to separate the case from the ink background.
 */
export function installStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  quality: WatchQuality,
) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = quality === "low" ? 0.9 : 1.05;
  room.traverse((object) => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose?.();
  });
  pmrem.dispose();
  return env;
}

export function installStudioLights(scene: THREE.Scene) {
  const key = new THREE.DirectionalLight(0xfff1d6, 2.1);
  key.position.set(2.8, 3.6, 3.4);
  scene.add(key);

  const rim = new THREE.DirectionalLight(0x9fb6d6, 1.15);
  rim.position.set(-3.6, 1.4, -2.8);
  scene.add(rim);

  const bounce = new THREE.PointLight(0xc9a86c, 12, 9, 2);
  bounce.position.set(-0.4, -1.8, 1.6);
  scene.add(bounce);

  const top = new THREE.DirectionalLight(0xf4efe6, 0.5);
  top.position.set(0, 4, 0.6);
  scene.add(top);

  return { key, rim, bounce, top };
}

/** Camera framed for a 42mm case: 35° on a 1.0-unit radius reads as product photography. */
export function createStudioCamera(aspect = 1) {
  const camera = new THREE.PerspectiveCamera(32, aspect, 0.1, 60);
  camera.position.set(0, 0.15, 5.1);
  return camera;
}

export function disposeObject(root: THREE.Object3D) {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    mesh.geometry?.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else if (material) disposeMaterial(material);
  });
}

export function disposeMaterial(material: THREE.Material) {
  const textured = material as THREE.MeshStandardMaterial;
  textured.map?.dispose();
  textured.normalMap?.dispose();
  textured.roughnessMap?.dispose();
  textured.metalnessMap?.dispose();
  textured.emissiveMap?.dispose();
  textured.alphaMap?.dispose();
  material.dispose();
}

export const damp = (current: number, target: number, lambda: number, delta: number) =>
  THREE.MathUtils.damp(current, target, lambda, delta);

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export function range(value: number, from: number, to: number) {
  return clamp01((value - from) / (to - from || 1));
}

export function smoothstep(from: number, to: number, value: number) {
  const t = range(value, from, to);
  return t * t * (3 - 2 * t);
}
