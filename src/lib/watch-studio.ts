import * as THREE from "three";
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
 * A real HDR studio panorama, built as float radiance rather than a room of
 * grey boxes. Each softbox is a long, bright source: it is the length of the
 * reflections, not their colour alone, that makes brushed gold read as gold.
 * Equirectangular, linear light, so PMREM can prefilter it into roughness mips.
 */
export type StudioHdriLobe = {
  role: "key" | "fill" | "rim" | "top" | "floor";
  /** centre in equirectangular uv */
  u: number;
  v: number;
  /** angular half-size, in uv */
  axisU: number;
  axisV: number;
  /** linear radiance at the centre, well above 1 so it blooms in a metal */
  intensity: number;
  color: [number, number, number];
};

export const STUDIO_HDRI_LOBES: StudioHdriLobe[] = [
  {
    role: "key",
    u: 0.655,
    v: 0.26,
    axisU: 0.15,
    axisV: 0.2,
    intensity: 30,
    color: [1.0, 0.86, 0.66],
  },
  {
    role: "fill",
    u: 0.24,
    v: 0.42,
    axisU: 0.21,
    axisV: 0.3,
    intensity: 5.5,
    color: [0.68, 0.78, 0.95],
  },
  {
    role: "rim",
    u: 0.865,
    v: 0.42,
    axisU: 0.055,
    axisV: 0.31,
    intensity: 60,
    color: [1.0, 0.97, 0.9],
  },
  {
    role: "top",
    u: 0.5,
    v: 0.045,
    axisU: 0.36,
    axisV: 0.09,
    intensity: 4.5,
    color: [1.0, 0.95, 0.88],
  },
  {
    role: "floor",
    u: 0.48,
    v: 0.96,
    axisU: 0.55,
    axisV: 0.14,
    intensity: 1.1,
    color: [0.42, 0.3, 0.18],
  },
];

/** Float RGBA radiance for an equirectangular studio, row 0 = zenith. */
export function studioHdriData(width = 512, height = 256) {
  const data = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      // A dim, warm cyclorama: the bench is dark, never black.
      const sky = 1 - Math.abs(v - 0.42) * 1.6;
      let r = 0.0055 + Math.max(0, sky) * 0.004;
      let g = 0.0048 + Math.max(0, sky) * 0.0032;
      let b = 0.0042 + Math.max(0, sky) * 0.0026;

      for (const lobe of STUDIO_HDRI_LOBES) {
        let du = Math.abs(u - lobe.u);
        if (du > 0.5) du = 1 - du;
        const dv = Math.abs(v - lobe.v);
        // An elliptical source, soft at the edge but with an HDR core.
        const e = Math.sqrt((du / lobe.axisU) ** 2 + (dv / lobe.axisV) ** 2);
        if (e >= 1.6) continue;
        const core = e < 1 ? (1 - e * e) ** 2 : 0;
        const halo = Math.exp(-e * 2.2) * 0.07;
        const light = (core + halo) * lobe.intensity;
        r += lobe.color[0] * light;
        g += lobe.color[1] * light;
        b += lobe.color[2] * light;
      }

      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 1;
    }
  }
  return data;
}

/** Half-float texture from the procedural panorama; PMREM turns it into the IBL. */
export function createStudioHdriTexture(width: number, height: number) {
  const source = studioHdriData(width, height);
  const half = new Uint16Array(source.length);
  for (let i = 0; i < source.length; i += 1) half[i] = THREE.DataUtils.toHalfFloat(source[i]);
  const texture = new THREE.DataTexture(
    half,
    width,
    height,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
  );
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * HDRI image-based lighting: long softbox reflections in the metal, plus a
 * three-point rig (key, fill, rim) for the crisp specular that a low-dynamic
 * range environment cannot supply on its own.
 */
export function installStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  quality: WatchQuality,
) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const source = createStudioHdriTexture(quality === "low" ? 256 : 512, quality === "low" ? 128 : 256);
  const env = pmrem.fromEquirectangular(source).texture;
  source.dispose();
  scene.environment = env;
  // A 30–60 nit key inside a dark cyclorama is already strong light; above
  // about 0.9 the ivory dials clip and lose their guilloché.
  scene.environmentIntensity = quality === "low" ? 0.8 : 0.85;
  pmrem.dispose();
  return env;
}

export function installStudioLights(scene: THREE.Scene) {
  // Key: warm, high camera-right, behind the bezel at twelve.
  const key = new THREE.DirectionalLight(0xfff0d4, 2.35);
  key.position.set(2.8, 3.6, 3.4);
  scene.add(key);

  // Fill: cool and broad from camera-left, just lifting the caseback.
  const fill = new THREE.DirectionalLight(0xa8c0e0, 0.55);
  fill.position.set(-3.4, 1.1, 2.6);
  scene.add(fill);

  // Rim: a narrow strip behind the case, the edge that separates it from ink.
  const rim = new THREE.DirectionalLight(0xfff6e6, 1.35);
  rim.position.set(-1.6, 2.4, -3.2);
  scene.add(rim);

  return { key, fill, rim };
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

/**
 * The camera's opening move: most of the distance in the first 30% of the
 * time, then a long weighted settle. Starts exactly at 0, ends exactly at 1.
 */
export function easeOutExpo(value: number) {
  const t = clamp01(value);
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export type Spring = { value: number; velocity: number };

/**
 * Semi-implicit Euler damped spring. Unlike a sine it carries momentum: an
 * impulse overshoots and comes back, which is what a watch on a bench does.
 */
export function springStep(
  spring: Spring,
  target: number,
  stiffness: number,
  damping: number,
  delta: number,
) {
  const dt = Math.min(1 / 30, Math.max(0, delta));
  const acceleration = (target - spring.value) * stiffness - spring.velocity * damping;
  spring.velocity += acceleration * dt;
  spring.value += spring.velocity * dt;
  return spring;
}
