import * as THREE from "three";
import type { WatchDesign } from "../config/types";
import {
  dialOptions,
  markerOptions,
  strapOptions,
  type ConfiguratorState,
  type ConfiguratorStepId,
} from "../data/configurator";
import { QUALITY, type WatchQuality } from "./watch-quality";
import { balanceAngle, hairspringAngle } from "./journey";

/**
 * The watch, built out of real geometry rather than a photograph: a turned
 * case, a guilloché dial printed to a canvas, applied indices, dauphine hands,
 * a domed sapphire and the calibre underneath it.
 *
 * The model faces +z with a 1.0-unit case radius (≈ 42mm), so every scene can
 * frame it the same way.
 */

/** Shared clock for the procedural gold shimmer; the stage advances it per frame. */
export const watchClock = { value: 0 };

/**
 * Anisotropic brushed-gold finish, injected into the standard physical shader.
 *
 * The specular lobe is stretched along the meridian's own length: the glint
 * appears when the reflected view lies across the brushing, so it tracks the
 * camera as it orbits instead of being a flat gold tint. A per-fragment
 * striation varies roughness along the short axis, the way a hand-finished
 * inlay catches a bench lamp.
 */
function installGoldShimmer(material: THREE.MeshStandardMaterial, strength = 0.35) {
  const uniforms = {
    uShimmer: watchClock,
    uShimmerStrength: { value: strength },
    uGold: { value: new THREE.Color(0xdaa63f) },
  };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uShimmer = uniforms.uShimmer;
    shader.uniforms.uShimmerStrength = uniforms.uShimmerStrength;
    shader.uniforms.uGold = uniforms.uGold;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vShimmerLocal;\nvarying vec3 vShimmerWorld;\nvarying vec3 vShimmerNormalW;",
      )
      .replace(
        "#include <project_vertex>",
        [
          "vShimmerLocal = position;",
          "vShimmerWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
          "vShimmerNormalW = normalize(mat3(modelMatrix) * objectNormal);",
          "#include <project_vertex>",
        ].join("\n"),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "uniform float uShimmer;",
          "uniform float uShimmerStrength;",
          "uniform vec3 uGold;",
          "varying vec3 vShimmerLocal;",
          "varying vec3 vShimmerWorld;",
          "varying vec3 vShimmerNormalW;",
        ].join("\n"),
      )
      .replace(
        "#include <roughnessmap_fragment>",
        [
          "#include <roughnessmap_fragment>",
          "float brushStriation = 0.5 + 0.5 * sin(vShimmerLocal.x * 3800.0 + vShimmerLocal.y * 34.0);",
          "roughnessFactor = clamp(roughnessFactor * mix(0.62, 1.18, brushStriation), 0.045, 1.0);",
        ].join("\n"),
      )
      .replace(
        "#include <tonemapping_fragment>",
        [
          // Injected before ACES, in linear light, so the glint rolls off with
          // the rest of the frame instead of clipping to a flat white bar.
          "vec3 shimmerView = normalize(cameraPosition - vShimmerWorld);",
          "vec3 shimmerNormal = normalize(vShimmerNormalW);",
          "vec3 shimmerTangent = normalize(vec3(0.0, 1.0, 0.0) - shimmerNormal * dot(shimmerNormal, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0));",
          "vec3 shimmerReflect = reflect(-shimmerView, shimmerNormal);",
          "float shimmerAcross = clamp(1.0 - abs(dot(shimmerReflect, shimmerTangent)), 0.0, 1.0);",
          "float shimmerGlint = pow(shimmerAcross, 7.0);",
          "float shimmerGrazing = pow(1.0 - clamp(abs(dot(shimmerNormal, shimmerView)), 0.0, 1.0), 2.0);",
          "float shimmerTravel = 0.5 + 0.5 * sin(vShimmerLocal.y * 38.0 - uShimmer * 1.4);",
          "float shimmerGain = shimmerGlint * (0.35 + 0.65 * shimmerTravel) + shimmerGrazing * 0.12 * shimmerTravel;",
          "gl_FragColor.rgb += uGold * shimmerGain * uShimmerStrength;",
          "#include <tonemapping_fragment>",
        ].join("\n"),
      );
  };
  material.needsUpdate = true;
}

/* ------------------------------------------------------- dial relief */

/**
 * Engine-turned relief, carried in the normal rather than the colour.
 *
 * Real guilloché is cut, not printed: concentric reeding with the rose-engine's
 * slow eccentric wave through it, crossed by fine radial striae. Because it
 * lives in the normal, the dial's highlight breaks and travels as the key light
 * or the camera moves — which no painted texture can do.
 */
const REEDING = 34;
const STRIAE = 120;
const RELIEF_SLOPE = 0.0026;

function reliefHeight(u: number, v: number) {
  const r = Math.min(1, Math.hypot(u, v));
  const theta = Math.atan2(v, u);
  const reeding = Math.sin(r * REEDING * Math.PI * 2 + 0.3 * Math.sin(theta * 18));
  const striae = Math.sin(theta * STRIAE + 6 * r) * (0.16 + 0.4 * r);
  return reeding * 0.62 + striae * 0.3;
}

/** Height → unit tangent-space normal. `u`, `v` are dial coordinates in −1…1. */
export function guillocheNormal(u: number, v: number): [number, number, number] {
  const e = 1 / 512;
  const dx = (reliefHeight(u + e, v) - reliefHeight(u - e, v)) / (2 * e) * RELIEF_SLOPE;
  const dy = (reliefHeight(u, v + e) - reliefHeight(u, v - e)) / (2 * e) * RELIEF_SLOPE;
  const length = Math.hypot(dx, dy, 1);
  return [-dx / length, -dy / length, 1 / length];
}

let guillocheMap: { size: number; texture: THREE.CanvasTexture | null } | null = null;

/**
 * The cut baked once per page and shared by every dial colour. 512 is the floor:
 * the reeding is roughly 3 pixels apart there, and the relief is a micro-surface
 * whose job is to break the highlight, not to be read as a pattern.
 */
function guillocheNormalMap(requested: number) {
  const size = Math.min(requested, 512);
  if (guillocheMap?.size === size) return guillocheMap.texture;
  guillocheMap?.texture?.dispose();
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    guillocheMap = { size, texture: null };
    return null;
  }
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = 1 - (y / (size - 1)) * 2;
    for (let x = 0; x < size; x += 1) {
      heights[y * size + x] = reliefHeight((x / (size - 1)) * 2 - 1, v);
    }
  }
  const step = 2 / (size - 1);
  const image = typeof ctx.createImageData === "function" ? ctx.createImageData(size, size) : null;
  if (!image?.data) {
    // A stub or a canvas that cannot hand out pixels: the dial keeps its colour
    // map and simply has no relief, which is what a non-rendering host gets.
    guillocheMap = { size, texture: null };
    return null;
  }
  const at = (x: number, y: number) =>
    heights[Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = ((at(x + 1, y) - at(x - 1, y)) / (2 * step)) * RELIEF_SLOPE;
      const dy = ((at(x, y + 1) - at(x, y - 1)) / (2 * step)) * RELIEF_SLOPE;
      const length = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      image.data[i] = Math.round((-dx / length) * 127.5 + 127.5);
      image.data[i + 1] = Math.round((-dy / length) * 127.5 + 127.5);
      image.data[i + 2] = Math.round((1 / length) * 127.5 + 127.5);
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  guillocheMap = { size, texture };
  return texture;
}

/**
 * Grand feu enamel: pigment fired under a glaze.
 *
 * The colour layer is dielectric and slightly rough — powdered oxides are not a
 * mirror — while the glaze is a clearcoat at almost no roughness. That second
 * layer is what makes a fired dial read as depth you look into instead of a
 * plastic disc with one smooth highlight.
 */
export function enamelMaterial(dialSize: number) {
  const normalMap = guillocheNormalMap(dialSize);
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.34,
    ior: 1.52,
    specularIntensity: 0.85,
    clearcoat: 1,
    clearcoatRoughness: 0.055,
    clearcoatNormalMap: normalMap,
    clearcoatNormalScale: new THREE.Vector2(0.22, 0.22),
    normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    envMapIntensity: 0.8,
  });
}

export type WatchModel = {
  root: THREE.Group;
  caseBand: THREE.Group;
  bezel: THREE.Group;
  dial: THREE.Group;
  hands: THREE.Group;
  secondHand: THREE.Object3D;
  crystal: THREE.Mesh;
  strap: THREE.Group;
  movement: THREE.Group;
  tick: (elapsed: number) => void;
};

const METALS: Record<
  WatchDesign["caseMetal"],
  { color: number; roughness: number; env: number }
> = {
  steel: { color: 0xc9ced5, roughness: 0.17, env: 1.1 },
  gold: { color: 0xd8b26c, roughness: 0.21, env: 1.05 },
  rose: { color: 0xd9a189, roughness: 0.21, env: 1.05 },
  black: { color: 0x22222a, roughness: 0.36, env: 0.85 },
};

const GOLD = 0xc9a86c;
const ROMAN = ["XII", "I", "II", "III", "IIII", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
const ARABIC = ["12", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"];

export function buildWatchModel(design: WatchDesign, quality: WatchQuality = "high"): WatchModel {
  const q = QUALITY[quality];
  const root = new THREE.Group();
  root.name = "watch";

  const metal = METALS[design.caseMetal] ?? METALS.gold;
  const metalMaterial = new THREE.MeshStandardMaterial({
    color: metal.color,
    metalness: 1,
    roughness: metal.roughness,
    envMapIntensity: metal.env,
  });
  const polishedMaterial = metalMaterial.clone();
  polishedMaterial.roughness = Math.max(0.06, metal.roughness - 0.09);
  polishedMaterial.envMapIntensity = metal.env + 0.15;
  const matteMetal = metalMaterial.clone();
  matteMetal.roughness = 0.52;
  matteMetal.envMapIntensity = 0.7;

  const goldMaterial = new THREE.MeshStandardMaterial({
    color: GOLD,
    metalness: 1,
    roughness: 0.18,
    envMapIntensity: 1.2,
  });
  installGoldShimmer(goldMaterial);
  // The meridian gets the full anisotropic finish: a polished inlay, not the
  // softer gold of indices and hands.
  const meridianMaterial = new THREE.MeshStandardMaterial({
    color: GOLD,
    metalness: 1,
    roughness: 0.11,
    envMapIntensity: 1.45,
  });
  installGoldShimmer(meridianMaterial, 1.0);

  const caseBand = new THREE.Group();
  caseBand.name = "case";
  caseBand.add(new THREE.Mesh(turnedCase(q.segments), metalMaterial));
  caseBand.add(buildLugs(metalMaterial, q.segments));
  caseBand.add(buildCrown(polishedMaterial));
  root.add(caseBand);

  const bezel = new THREE.Group();
  bezel.name = "bezel";
  bezel.add(buildBezel(design.bezel, metalMaterial, polishedMaterial, matteMetal, q.segments));
  root.add(bezel);

  const dial = new THREE.Group();
  dial.name = "dial";
  buildDial(dial, design, meridianMaterial, polishedMaterial, q);
  root.add(dial);

  const hands = new THREE.Group();
  hands.name = "hands";
  const { group: handGroup, secondHand } = buildHands(design, polishedMaterial, goldMaterial);
  hands.add(handGroup);
  hands.position.z = 0.012;
  root.add(hands);

  const crystal = buildCrystal(q.segments, q.shadow > 0);
  root.add(crystal);

  const strap = new THREE.Group();
  strap.name = "strap";
  buildStrap(strap, design, metalMaterial, q);
  root.add(strap);

  const movement = new THREE.Group();
  movement.name = "movement";
  const calibre = buildMovement(design, q);
  movement.add(calibre.group);
  root.add(movement);

  const tick = (elapsed: number) => {
    secondHand.rotation.z = -((elapsed / 60) * Math.PI * 2) % (Math.PI * 2);
    calibre.tick(elapsed);
  };

  return { root, caseBand, bezel, dial, hands, secondHand, crystal, strap, movement, tick };
}

/* ------------------------------------------------------------------ case */

/** Revolve a real caseband + bezel profile: caseback dome, waist, bezel lip, inner wall. */
function turnedCase(segments: number) {
  const profile: [number, number][] = [
    [0.0, -0.3],
    [0.3, -0.302],
    [0.56, -0.294],
    [0.75, -0.276],
    [0.885, -0.242],
    [0.952, -0.186],
    [0.988, -0.09],
    [1.0, 0.0],
    [0.99, 0.046],
    [0.962, 0.072],
    [0.932, 0.088],
    [0.895, 0.082],
    [0.878, 0.05],
    [0.872, 0.012],
  ];
  const points = profile.map(([radius, z]) => new THREE.Vector2(radius, z));
  const geometry = new THREE.LatheGeometry(points, segments);
  geometry.rotateX(Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function buildLugs(material: THREE.Material, segments: number) {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.085, 0);
  shape.lineTo(0.085, 0);
  shape.lineTo(0.105, 0.3);
  shape.quadraticCurveTo(0.1, 0.36, 0.03, 0.365);
  shape.lineTo(-0.03, 0.365);
  shape.quadraticCurveTo(-0.1, 0.36, -0.105, 0.3);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.19,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: Math.max(6, segments / 12),
  });
  geometry.translate(0, 0, -0.095);
  geometry.computeVertexNormals();

  for (const y of [1, -1]) {
    for (const x of [1, -1]) {
      const lug = new THREE.Mesh(geometry, material);
      lug.position.set(x * 0.6, y * 0.88, -0.03);
      lug.rotation.z = x * y * -0.12;
      if (y < 0) lug.rotation.y = Math.PI;
      group.add(lug);
    }
  }
  return group;
}

function buildCrown(material: THREE.Material) {
  const group = new THREE.Group();
  group.name = "crown";
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 20), material);
  stem.rotation.z = Math.PI / 2;
  stem.position.set(1.03, 0, 0);
  group.add(stem);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.088, 0.075, 32), material);
  crown.rotation.z = Math.PI / 2;
  crown.position.set(1.115, 0, 0);
  group.add(crown);

  const knurl = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.008, 8, 36), material);
  knurl.rotation.y = Math.PI / 2;
  knurl.position.set(1.12, 0, 0);
  group.add(knurl);

  const cabochon = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x5b1f2a, metalness: 0.2, roughness: 0.28 }),
  );
  cabochon.rotation.z = -Math.PI / 2;
  cabochon.position.set(1.155, 0, 0);
  cabochon.scale.set(0.5, 1, 1);
  group.add(cabochon);
  return group;
}

function buildBezel(
  style: WatchDesign["bezel"],
  metal: THREE.Material,
  polished: THREE.Material,
  matte: THREE.Material,
  segments: number,
) {
  const group = new THREE.Group();
  if (style === "fluted") {
    const count = Math.max(24, Math.round(segments / 2));
    const flute = new THREE.BoxGeometry(0.032, 0.05, 0.085);
    const mesh = new THREE.InstancedMesh(flute, polished, count);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      position.set(Math.sin(angle) * 0.925, Math.cos(angle) * 0.925, 0.058);
      quaternion.setFromEuler(new THREE.Euler(0.34, -angle, 0, "YXZ"));
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  } else if (style === "ceramic") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.905, 0.062, 18, segments), matte);
    ring.position.z = 0.062;
    ring.scale.z = 0.7;
    group.add(ring);
  } else if (style === "tachymeter") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 16, segments), polished);
    ring.position.z = 0.066;
    group.add(ring);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(0.846, 0.012, 8, segments), metal);
    inner.position.z = 0.07;
    group.add(inner);
  } else {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.945, 0.018, 10, segments), polished);
    ring.position.z = 0.078;
    group.add(ring);
  }
  return group;
}

/* ------------------------------------------------------------------ dial */

function buildDial(
  group: THREE.Group,
  design: WatchDesign,
  meridianMaterial: THREE.Material,
  metal: THREE.Material,
  q: (typeof QUALITY)[WatchQuality],
) {
  const back = new THREE.Mesh(
    new THREE.CylinderGeometry(0.884, 0.884, 0.045, q.segments),
    new THREE.MeshStandardMaterial({ color: 0x14110e, roughness: 0.7, metalness: 0.2 }),
  );
  back.rotation.x = Math.PI / 2;
  back.position.z = -0.024;
  group.add(back);

  const texture = makeDialTexture(design, q.dial);
  const faceMaterial = enamelMaterial(q.dial);
  faceMaterial.map = texture;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.884, q.segments), faceMaterial);
  face.position.z = 0.001;
  group.add(face);

  group.add(buildIndices(design, metal, q.segments));

  // The maison's meridian: a gold inlay thinner than a hair, always at twelve.
  const meridian = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.3, 0.005), meridianMaterial);
  meridian.name = "meridian";
  meridian.position.set(0, 0.6, 0.006);
  group.add(meridian);
}

function buildIndices(design: WatchDesign, material: THREE.Material, segments: number) {
  const group = new THREE.Group();
  const style = design.markers;
  const radius = 0.735;

  if (style === "baton" || style === "roman" || style === "arabic") {
    const form =
      style === "baton"
        ? { width: 0.03, height: 0.115 }
        : style === "roman"
          ? { width: 0.022, height: 0.08 }
          : { width: 0.018, height: 0.055 };
    const geometry = new THREE.BoxGeometry(form.width, form.height, 0.02);
    const count = 12;
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);
    const euler = new THREE.Euler();
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const cardinal = i % 3 === 0;
      position.set(Math.sin(angle) * radius, Math.cos(angle) * radius, 0.014);
      euler.set(0, 0, -angle);
      quaternion.setFromEuler(euler);
      scale.set(1, cardinal ? 1.18 : 0.86, 1);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  } else {
    const geometry = new THREE.CylinderGeometry(0.024, 0.024, 0.022, Math.max(12, segments / 8));
    geometry.rotateX(Math.PI / 2);
    const count = 12;
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      position.set(Math.sin(angle) * radius, Math.cos(angle) * radius, 0.012);
      const cardinal = i % 3 === 0;
      scale.setScalar(cardinal ? 1.35 : 0.9);
      matrix.compose(position, quaternion, scale);
      mesh.setMatrixAt(i, matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  // A minute track of polished pips, dense enough to catch the key light.
  const pipGeometry = new THREE.BoxGeometry(0.006, 0.026, 0.008);
  const pips = new THREE.InstancedMesh(
    pipGeometry,
    new THREE.MeshStandardMaterial({ color: 0xf4efe6, metalness: 0.4, roughness: 0.3 }),
    60,
  );
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);
  const euler = new THREE.Euler();
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * Math.PI * 2;
    position.set(Math.sin(angle) * 0.848, Math.cos(angle) * 0.848, 0.014);
    euler.set(0, 0, -angle);
    quaternion.setFromEuler(euler);
    matrix.compose(position, quaternion, scale);
    pips.setMatrixAt(i, matrix);
  }
  pips.instanceMatrix.needsUpdate = true;
  group.add(pips);

  return group;
}

function makeDialTexture(design: WatchDesign, size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (!ctx) return texture;

  const c = size / 2;
  const R = size / 2;
  const base = design.dial || "#f3ead8";
  const ink = design.dialText || "#1a1814";

  const wash = ctx.createRadialGradient(c - R * 0.3, c - R * 0.34, R * 0.05, c, c, R);
  wash.addColorStop(0, mix(base, "#ffffff", 0.14));
  wash.addColorStop(0.62, base);
  wash.addColorStop(1, mix(base, "#000000", 0.14));
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, size, size);

  // Sunburst brush strokes.
  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = `rgba(255,255,255,0.05)`;
  ctx.lineWidth = Math.max(1, size / 900);
  for (let i = 0; i < 180; i += 1) {
    const angle = (i / 180) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * R * 0.12, Math.sin(angle) * R * 0.12);
    ctx.lineTo(Math.cos(angle) * R * 0.99, Math.sin(angle) * R * 0.99);
    ctx.stroke();
  }
  ctx.strokeStyle = `rgba(0,0,0,0.05)`;
  ctx.lineWidth = Math.max(1, size / 700);
  for (let ring = R * 0.16; ring < R * 0.98; ring += size / 128) {
    ctx.beginPath();
    ctx.arc(0, 0, ring, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Minute track.
  ctx.save();
  ctx.translate(c, c);
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 60; i += 1) {
    const angle = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    const outer = R * 0.965;
    const inner = R * (major ? 0.9 : 0.93);
    ctx.lineWidth = major ? size / 300 : size / 700;
    ctx.beginPath();
    ctx.moveTo(Math.sin(angle) * inner, -Math.cos(angle) * inner);
    ctx.lineTo(Math.sin(angle) * outer, -Math.cos(angle) * outer);
    ctx.stroke();
  }
  ctx.restore();

  if (design.markers === "roman" || design.markers === "arabic") {
    const numerals = design.markers === "roman" ? ROMAN : ARABIC;
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${design.markers === "roman" ? 500 : 400} ${Math.round(
      R * (design.markers === "roman" ? 0.14 : 0.125),
    )}px ${design.markers === "roman" ? "Georgia, 'Times New Roman', serif" : "'Outfit', sans-serif"}`;
    numerals.forEach((numeral, index) => {
      if (index === 0) return;
      const angle = (index / 12) * Math.PI * 2;
      ctx.save();
      ctx.translate(c + Math.sin(angle) * R * 0.71, c - Math.cos(angle) * R * 0.71);
      ctx.rotate(angle > Math.PI ? angle + Math.PI : angle);
      ctx.globalAlpha = 0.88;
      ctx.fillText(numeral, 0, 0);
      ctx.restore();
    });
  }

  // Printing.
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.92;
  ctx.font = `500 ${Math.round(R * 0.082)}px 'Outfit', sans-serif`;
  ctx.fillText("HORLOGE", c, c - R * 0.48);
  ctx.globalAlpha = 0.62;
  ctx.font = `400 ${Math.round(R * 0.036)}px 'Outfit', sans-serif`;
  ctx.fillText("GENÈVE", c, c - R * 0.375);

  ctx.globalAlpha = 0.7;
  ctx.font = `400 ${Math.round(R * 0.032)}px 'Outfit', sans-serif`;
  ctx.fillText(design.chronograph ? "CHRONOGRAPHE" : "AUTOMATIQUE", c, c + R * 0.42);
  ctx.font = `400 ${Math.round(R * 0.026)}px 'Outfit', sans-serif`;
  ctx.globalAlpha = 0.45;
  ctx.fillText("SWISS MADE", c, c + R * 0.52);

  if (design.chronograph) {
    for (const angle of [Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
      const cx = c + Math.cos(angle) * R * 0.46;
      const cy = c + Math.sin(angle) * R * 0.46;
      const radius = R * 0.2;
      const well = ctx.createRadialGradient(cx, cy - radius * 0.4, 1, cx, cy, radius);
      well.addColorStop(0, mix(base, "#ffffff", 0.06));
      well.addColorStop(1, mix(base, "#000000", 0.12));
      ctx.globalAlpha = 1;
      ctx.fillStyle = well;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = size / 800;
      ctx.stroke();
      ctx.globalAlpha = 0.5;
      // A register is graduated in thirty ticks, and every sixth of them is a
      // major mark; draw the major marks heavier, as on a real sub-dial.
      const ticks = 30;
      const majors = 6;
      for (let i = 0; i < ticks; i += 1) {
        const tick = (i / ticks) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(tick) * radius * 0.82, cy + Math.sin(tick) * radius * 0.82);
        ctx.lineTo(cx + Math.cos(tick) * radius * 0.96, cy + Math.sin(tick) * radius * 0.96);
        ctx.lineWidth = i % (ticks / majors) === 0 ? size / 420 : size / 800;
        ctx.stroke();
      }
    }
  }

  if (design.dateWindow) {
    const w = R * 0.13;
    const h = R * 0.09;
    const x = c + R * 0.6;
    const y = c;
    ctx.globalAlpha = 1;
    ctx.fillStyle = mix(base, "#ffffff", 0.16);
    ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = size / 720;
    ctx.strokeRect(x - w / 2, y - h / 2, w, h);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = ink;
    ctx.font = `500 ${Math.round(R * 0.062)}px 'Outfit', sans-serif`;
    ctx.fillText("8", x, y + R * 0.004);
  }

  texture.needsUpdate = true;
  return texture;
}

/* ----------------------------------------------------------------- hands */

function buildHands(
  design: WatchDesign,
  metal: THREE.Material,
  gold: THREE.Material,
) {
  const group = new THREE.Group();
  const handMaterial = design.hands === "sport" ? gold : metal;
  const lengthScale = design.chronograph ? 0.94 : 1;

  const hour = handPivot(0.5 * lengthScale, 0.058, 0.017, handMaterial);
  hour.rotation.z = -((10 + 10 / 60) / 12) * Math.PI * 2;
  group.add(hour);

  const minute = handPivot(0.79 * lengthScale, 0.042, 0.015, handMaterial);
  minute.rotation.z = -(10 / 60) * Math.PI * 2;
  group.add(minute);

  const second = new THREE.Object3D();
  const needle = new THREE.Mesh(
    new THREE.BoxGeometry(0.0085, 0.9, 0.006),
    new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.16, envMapIntensity: 1.3 }),
  );
  needle.position.y = 0.4;
  second.add(needle);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.15, 0.006), gold);
  tail.position.y = -0.08;
  second.add(tail);
  const counterweight = new THREE.Mesh(
    new THREE.TorusGeometry(0.038, 0.008, 8, 28),
    new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.2 }),
  );
  counterweight.position.y = -0.15;
  second.add(counterweight);
  second.position.z = 0.026;
  group.add(second);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.05, 0.03, 24),
    new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.16 }),
  );
  cap.rotation.x = Math.PI / 2;
  cap.position.z = 0.04;
  group.add(cap);

  return { group, secondHand: second };
}

function handPivot(length: number, width: number, depth: number, material: THREE.Material) {
  const pivot = new THREE.Object3D();
  const shape = new THREE.Shape();
  shape.moveTo(0, -length * 0.22);
  shape.lineTo(width, length * 0.06);
  shape.lineTo(0, length);
  shape.lineTo(-width, length * 0.06);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.5,
    bevelSize: width * 0.12,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.z = 0.008;
  pivot.add(mesh);
  return pivot;
}

/* ---------------------------------------------------------------- crystal */

function buildCrystal(segments: number, refractive: boolean) {
  const dome: [number, number][] = [
    [0.0, 0.135],
    [0.3, 0.133],
    [0.56, 0.126],
    [0.75, 0.115],
    [0.845, 0.102],
    [0.875, 0.092],
  ];
  const geometry = new THREE.LatheGeometry(
    dome.map(([radius, z]) => new THREE.Vector2(radius, z)),
    segments,
  );
  geometry.rotateX(Math.PI / 2);
  geometry.computeVertexNormals();
  // Real refraction costs a screen-space pass; the low tier keeps the glassy
  // reflection-only crystal so a software rasteriser is not asked for it.
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xe8f0ff,
    metalness: 0,
    roughness: 0.03,
    transparent: true,
    opacity: refractive ? 1 : 0.16,
    envMapIntensity: 2.2,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    reflectivity: 0.75,
    transmission: refractive ? 1 : 0,
    thickness: refractive ? 0.32 : 0,
    ior: 1.77,
    attenuationColor: new THREE.Color(0xdfe9ff),
    attenuationDistance: 1.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const crystal = new THREE.Mesh(geometry, material);
  crystal.name = "crystal";
  crystal.renderOrder = 4;
  return crystal;
}

/* ------------------------------------------------------------------ strap */

function strapCurve(sign: number, points: [number, number][]) {
  return new THREE.CatmullRomCurve3(
    points.map(([y, z]) => new THREE.Vector3(0, y * sign, z)),
    false,
    "catmullrom",
    0.4,
  );
}

function buildStrap(
  group: THREE.Group,
  design: WatchDesign,
  metal: THREE.Material,
  q: (typeof QUALITY)[WatchQuality],
) {
  const color = new THREE.Color(design.strapColor || "#2a1f18");
  const path: [number, number][] = [
    [0.94, -0.04],
    [1.18, -0.16],
    [1.42, -0.42],
    [1.52, -0.82],
    [1.44, -1.22],
    [1.16, -1.48],
  ];

  if (design.strap === "bracelet") {
    const linkGeometry = new THREE.BoxGeometry(0.36, 0.13, 0.1);
    linkGeometry.translate(0, 0, 0);
    const material = new THREE.MeshStandardMaterial({
      color: (metal as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xc9ced5),
      metalness: 1,
      roughness: 0.3,
      envMapIntensity: 0.9,
    });
    const perSide = 16;
    const mesh = new THREE.InstancedMesh(linkGeometry, material, perSide * 2);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 0, 1);
    const scale = new THREE.Vector3(1, 1, 1);
    for (const sign of [1, -1]) {
      const curve = strapCurve(sign, path);
      for (let i = 0; i < perSide; i += 1) {
        const t = (i + 0.5) / perSide;
        const point = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t);
        quaternion.setFromUnitVectors(up, tangent);
        scale.set(1 - t * 0.16, 1, 1 - t * 0.2);
        matrix.compose(point, quaternion, scale);
        mesh.setMatrixAt(i + (sign > 0 ? 0 : perSide), matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
    return;
  }

  const leather = new THREE.MeshPhysicalMaterial({
    color,
    roughness: design.strap === "nato" ? 0.92 : 0.62,
    metalness: 0,
    clearcoat: design.strap === "nato" ? 0 : 0.35,
    clearcoatRoughness: 0.5,
    sheen: 0.6,
    sheenColor: new THREE.Color(mixHex(design.strapColor || "#2a1f18", "#ffffff", 0.25)),
    envMapIntensity: 0.55,
  });

  for (const sign of [1, -1]) {
    const curve = strapCurve(sign, path);
    const geometry = new THREE.TubeGeometry(curve, q.strap, 0.105, 12, false);
    geometry.scale(design.strap === "nato" ? 2.1 : 1.95, 1, 1);
    geometry.computeVertexNormals();
    const band = new THREE.Mesh(geometry, leather);
    group.add(band);
  }

  // Stitching along the alligator band, in a tone just off the leather.
  const stitchMaterial = new THREE.MeshStandardMaterial({
    color: mixHex(design.strapColor || "#2a1f18", "#e8d5a3", 0.45),
    roughness: 0.8,
  });
  for (const sign of [1, -1]) {
    const curve = strapCurve(sign, path);
    const count = 26;
    const stitch = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.008, 0.045, 0.008),
      stitchMaterial,
      count * 2,
    );
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const forward = new THREE.Vector3(0, 0, 1);
    const scale = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < count; i += 1) {
      const t = (i + 0.5) / count;
      const point = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t);
      quaternion.setFromUnitVectors(forward, tangent);
      for (const side of [-1, 1]) {
        const position = point.clone().add(new THREE.Vector3(side * 0.15, 0, 0));
        matrix.compose(position, quaternion, scale);
        stitch.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), matrix);
      }
    }
    stitch.instanceMatrix.needsUpdate = true;
    group.add(stitch);
  }

  const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.014, 8, 28), metal);
  buckle.position.set(0, -1.5, -1.34);
  buckle.rotation.x = Math.PI / 2.2;
  group.add(buckle);
}

/* --------------------------------------------------------------- movement */

function buildMovement(design: WatchDesign, q: (typeof QUALITY)[WatchQuality]) {
  const group = new THREE.Group();
  group.position.z = -0.14;

  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.83, 0.83, 0.05, q.segments),
    new THREE.MeshStandardMaterial({
      map: makeMovementTexture(sizeForMovement(q.dial), design),
      roughness: 0.42,
      metalness: 0.85,
      envMapIntensity: 0.9,
    }),
  );
  plate.rotation.x = Math.PI / 2;
  plate.position.z = -0.06;
  group.add(plate);

  const gilt = new THREE.MeshStandardMaterial({
    color: 0xbfa06a,
    metalness: 1,
    roughness: 0.3,
    envMapIntensity: 1,
  });

  const rotor = new THREE.Mesh(new THREE.CircleGeometry(0.78, Math.max(24, q.segments / 2), 0, Math.PI), gilt);
  rotor.position.z = -0.13;
  rotor.material.side = THREE.DoubleSide;
  group.add(rotor);

  const balanceWheel = new THREE.Group();
  balanceWheel.name = "balance";
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.016, 8, q.segments / 2), gilt);
  balanceWheel.add(rim);
  for (let i = 0; i < 3; i += 1) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.36, 0.008), gilt);
    spoke.rotation.z = (i / 3) * Math.PI;
    balanceWheel.add(spoke);
  }
  balanceWheel.position.set(0.34, -0.34, 0.02);
  group.add(balanceWheel);

  // The hairspring: a flat spiral that opens and closes with the balance. It is
  // the detail the escapement macro exists for, so it is drawn as a real curve
  // rather than baked into a texture.
  const springGroup = new THREE.Group();
  springGroup.name = "hairspring";
  const coil = Math.max(48, Math.round(q.segments));
  const spiral: THREE.Vector3[] = [];
  for (let i = 0; i <= coil; i += 1) {
    const t = i / coil;
    const angle = t * Math.PI * 11;
    const radius = 0.035 + t * 0.145;
    spiral.push(new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0));
  }
  const spring = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(spiral),
      Math.round(coil * 1.4),
      0.0032,
      5,
      false,
    ),
    new THREE.MeshStandardMaterial({
      color: 0xd8c9a4,
      metalness: 1,
      roughness: 0.18,
      envMapIntensity: 1.1,
    }),
  );
  springGroup.add(spring);
  springGroup.position.set(0.34, -0.34, 0.045);
  group.add(springGroup);

  const gears: THREE.Mesh[] = [];
  const gearTexture = makeGearTexture(128, 24);
  const gearMaterial = new THREE.MeshStandardMaterial({
    map: gearTexture,
    color: 0xc9a86c,
    metalness: 1,
    roughness: 0.34,
    transparent: true,
  });
  for (const [x, y, radius, speed] of [
    [-0.36, 0.28, 0.24, 0.4],
    [-0.2, -0.42, 0.17, -0.7],
    [0.44, 0.36, 0.13, 1.1],
  ] as const) {
    const gear = new THREE.Mesh(new THREE.CircleGeometry(radius, 36), gearMaterial);
    gear.position.set(x, y, 0.01);
    gear.userData.speed = speed;
    gears.push(gear);
    group.add(gear);
  }

  const tick = (elapsed: number) => {
    // 28,800 vibrations an hour: four full oscillations a second, ~240° of
    // amplitude. That is the speed the escapement macro is read against.
    balanceWheel.rotation.z = balanceAngle(elapsed);
    springGroup.rotation.z = hairspringAngle(elapsed);
    for (const gear of gears) {
      gear.rotation.z = elapsed * (gear.userData.speed as number);
    }
    rotor.rotation.z = Math.sin(elapsed * 0.32) * 0.5;
  };

  return { group, tick };
}

function sizeForMovement(dial: number) {
  return Math.min(1024, Math.max(256, Math.round(dial * 0.8)));
}

function makeMovementTexture(size: number, design: WatchDesign) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (!ctx) return texture;
  const c = size / 2;
  const R = size / 2;

  const plate = ctx.createRadialGradient(c - R * 0.2, c - R * 0.25, R * 0.05, c, c, R);
  plate.addColorStop(0, "#cbb488");
  plate.addColorStop(0.55, "#a98f63");
  plate.addColorStop(1, "#6d5a3c");
  ctx.fillStyle = plate;
  ctx.fillRect(0, 0, size, size);

  // Perlage: overlapping grained circles, the way a mainplate is finished.
  for (let y = 0; y < size; y += size / 26) {
    for (let x = 0; x < size; x += size / 26) {
      const grain = ctx.createRadialGradient(
        x + (y % 2 ? size / 52 : 0),
        y - size / 90,
        1,
        x + (y % 2 ? size / 52 : 0),
        y,
        size / 46,
      );
      grain.addColorStop(0, "rgba(255,246,220,0.16)");
      grain.addColorStop(1, "rgba(40,30,12,0.05)");
      ctx.fillStyle = grain;
      ctx.beginPath();
      ctx.arc(x, y, size / 46, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bridges raked the other way, with jewels set into them.
  ctx.strokeStyle = "rgba(30,24,14,0.5)";
  ctx.lineWidth = size / 140;
  ctx.fillStyle = "rgba(232,214,170,0.16)";
  for (const [cx, cy, w, h, angle] of [
    [-0.1, 0.32, 1.0, 0.24, 0.32],
    [0.2, -0.2, 0.9, 0.2, -0.4],
    [-0.3, -0.3, 0.7, 0.18, 0.9],
  ] as const) {
    ctx.save();
    ctx.translate(c + cx * R, c + cy * R);
    ctx.rotate(angle);
    ctx.beginPath();
    roundRect(ctx, -w * R * 0.5, -h * R * 0.5, w * R, h * R, size / 40);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  for (const [x, y] of [
    [-0.28, 0.34],
    [0.18, -0.18],
    [0.46, 0.12],
    [-0.12, -0.44],
  ] as const) {
    const jewel = ctx.createRadialGradient(c + x * R, c + y * R, 1, c + x * R, c + y * R, size / 26);
    jewel.addColorStop(0, "#d64a63");
    jewel.addColorStop(1, "#6a1024");
    ctx.fillStyle = jewel;
    ctx.beginPath();
    ctx.arc(c + x * R, c + y * R, size / 30, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = "rgba(40,32,18,0.55)";
  ctx.font = `500 ${Math.round(R * 0.07)}px 'Outfit', sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("H-12", c - R * 0.36, c - R * 0.08);
  ctx.font = `400 ${Math.round(R * 0.038)}px 'Outfit', sans-serif`;
  ctx.fillText(`${design.chronograph ? 34 : 28} JEWELS`, c - R * 0.36, c + R * 0.02);

  texture.needsUpdate = true;
  return texture;
}

function makeGearTexture(size: number, teeth: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (!ctx) return texture;
  const c = size / 2;
  const outer = size * 0.48;
  const inner = size * 0.4;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const a0 = (i / teeth) * Math.PI * 2;
    const a1 = ((i + 0.5) / teeth) * Math.PI * 2;
    const a2 = ((i + 1) / teeth) * Math.PI * 2;
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.cos(a0) * inner, c + Math.sin(a0) * inner);
    ctx.lineTo(c + Math.cos(a0) * outer, c + Math.sin(a0) * outer);
    ctx.lineTo(c + Math.cos(a1) * outer, c + Math.sin(a1) * outer);
    ctx.lineTo(c + Math.cos(a2) * inner, c + Math.sin(a2) * inner);
    ctx.closePath();
  }
  ctx.fill();
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.arc(c, c, size * 0.1, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(c + Math.cos(angle) * size * 0.26, c + Math.sin(angle) * size * 0.26, size * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
  texture.needsUpdate = true;
  return texture;
}

/* ------------------------------------------------------------------ utils */

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
}

function parseHex(hex: string) {
  // CSS shorthand (#abc) doubles each digit, so expand a short group to its
  // repeated form and the three-digit and six-digit cases parse the same way.
  const full = hex
    .replace("#", "")
    .replace(/^([0-9a-f])([0-9a-f])([0-9a-f])$/i, "$1$1$2$2$3$3");
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function mix(from: string, to: string, amount: number) {
  return mixHex(from, to, amount);
}

export function mixHex(from: string, to: string, amount: number) {
  const a = parseHex(from);
  const b = parseHex(to);
  const channel = (x: number, y: number) =>
    Math.round(x + (y - x) * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(a.r, b.r)}${channel(a.g, b.g)}${channel(a.b, b.b)}`;
}

/* ------------------------------------------------------- configurator */

export type ConfiguratorModel = {
  root: THREE.Group;
  /** Shared, swap-ready materials; the stage reads metal for depth-of-field cues. */
  materials: { metal: THREE.MeshStandardMaterial; polished: THREE.MeshStandardMaterial };
  apply: (state: ConfiguratorState) => void;
  tick: (elapsed: number) => void;
  dispose: () => void;
};

/**
 * Where the camera stands for each step, in the model's own space. `spin` is
 * applied to the watch, not the camera, so turning to the caseback keeps the
 * light and reflections fixed — the object turns on the bench, not the lens.
 */
export const CONFIGURATOR_VIEWS: Record<
  ConfiguratorStepId,
  { position: [number, number, number]; target: [number, number, number]; spin: number }
> = {
  // Each shot answers the question the step asks: how thick the case is, what
  // the dial does under the hand, how an index catches light, how the strap
  // falls, what is written on the back.
  case: { position: [4.9, 0.5, 3.35], target: [0, 0, 0], spin: 0 },
  dial: { position: [0, 0.05, 3.3], target: [0, 0, 0.05], spin: 0 },
  markers: { position: [0.72, 1.15, 1.55], target: [0.28, 0.42, 0.06], spin: 0.12 },
  strap: { position: [3.6, -0.85, 5.2], target: [0, -0.45, 0], spin: 0.62 },
  engraving: { position: [0, 0.03, 2.3], target: [0, 0, -0.29], spin: Math.PI },
};

function makeCasebackTexture(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  if (!ctx) return { texture, draw: () => {} };

  const draw = (engraving: string) => {
    const c = size / 2;
    const R = size / 2;
    ctx.clearRect(0, 0, size, size);
    const base = ctx.createRadialGradient(c - R * 0.25, c - R * 0.3, R * 0.1, c, c, R);
    base.addColorStop(0, "#3a3125");
    base.addColorStop(0.65, "#241d15");
    base.addColorStop(1, "#15110c");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = "rgba(201,168,108,0.34)";
    ctx.lineWidth = Math.max(1, size / 300);
    for (const radius of [0.9, 0.82, 0.5]) {
      ctx.beginPath();
      ctx.arc(c, c, R * radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(232,213,163,0.72)";
    ctx.font = `500 ${Math.round(size * 0.048)}px 'Outfit', system-ui, sans-serif`;
    ctx.fillText("MAISON HORLOGE", c, c - R * 0.42);
    ctx.fillText("GENÈVE · 1924", c, c + R * 0.46);

    if (engraving) {
      const width = R * 0.98;
      let fontSize = Math.round(size * 0.1);
      ctx.font = `500 ${fontSize}px 'Cormorant Garamond', Georgia, serif`;
      while (fontSize > size * 0.045 && ctx.measureText(engraving).width > width) {
        fontSize -= Math.round(size * 0.004);
        ctx.font = `500 ${fontSize}px 'Cormorant Garamond', Georgia, serif`;
      }
      // Engraved, not printed: a shadow above the letters and a lit lower edge.
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillText(engraving, c, c + fontSize * 0.36 + size * 0.006);
      ctx.fillStyle = "rgba(238,220,178,0.9)";
      ctx.fillText(engraving, c, c + fontSize * 0.36);
    } else {
      ctx.fillStyle = "rgba(232,213,163,0.4)";
      ctx.font = `italic 400 ${Math.round(size * 0.044)}px 'Cormorant Garamond', Georgia, serif`;
      ctx.fillText("No engraving", c, c + R * 0.06);
    }
    ctx.font = `400 ${Math.round(size * 0.032)}px 'Outfit', system-ui, sans-serif`;
    ctx.fillStyle = "rgba(232,213,163,0.5)";
    ctx.fillText("H-12 · N° 001/192", c, c + R * 0.3);
    texture.needsUpdate = true;
  };

  draw("");
  return { texture, draw };
}

/**
 * One geometry, every finish. Case metals are shared material references that
 * are recoloured in place; dials are pre-rendered textures; markers and straps
 * are built once each and toggled. Nothing is rebuilt and no model reloads
 * when an option changes — a swap is a material assignment.
 */
export function buildConfiguratorModel(quality: WatchQuality = "high"): ConfiguratorModel {
  const q = QUALITY[quality];
  const root = new THREE.Group();
  root.name = "configurator-watch";

  const metal = METALS.steel;
  const metalMaterial = new THREE.MeshStandardMaterial({
    color: metal.color,
    metalness: 1,
    roughness: metal.roughness,
    envMapIntensity: metal.env,
  });
  const polishedMaterial = metalMaterial.clone();
  polishedMaterial.roughness = Math.max(0.06, metal.roughness - 0.09);
  polishedMaterial.envMapIntensity = metal.env + 0.15;
  const matteMetal = metalMaterial.clone();
  matteMetal.roughness = 0.52;
  matteMetal.envMapIntensity = 0.7;
  const goldMaterial = new THREE.MeshStandardMaterial({
    color: GOLD,
    metalness: 1,
    roughness: 0.18,
    envMapIntensity: 1.2,
  });
  installGoldShimmer(goldMaterial);
  const meridianMaterial = new THREE.MeshStandardMaterial({
    color: GOLD,
    metalness: 1,
    roughness: 0.11,
    envMapIntensity: 1.45,
  });
  installGoldShimmer(meridianMaterial, 1.0);

  const caseBand = new THREE.Group();
  caseBand.name = "case";
  caseBand.add(new THREE.Mesh(turnedCase(q.segments), metalMaterial));
  caseBand.add(buildLugs(metalMaterial, q.segments));
  caseBand.add(buildCrown(polishedMaterial));
  root.add(caseBand);

  const bezel = new THREE.Group();
  bezel.name = "bezel";
  // All three bezels are built once and toggled: changing the case or the strap
  // must never rebuild geometry mid-composition.
  const bezelGroups = new Map<WatchDesign["bezel"], THREE.Group>();
  for (const style of ["fluted", "tachymeter", "ceramic"] as const) {
    const group = buildBezel(style, metalMaterial, polishedMaterial, matteMetal, q.segments);
    group.visible = style === "fluted";
    bezel.add(group);
    bezelGroups.set(style, group);
  }
  const setBezel = (style: WatchDesign["bezel"]) => {
    for (const [id, group] of bezelGroups) group.visible = id === style;
  };
  root.add(bezel);

  const dialGroup = new THREE.Group();
  dialGroup.name = "dial";
  const dialBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.884, 0.884, 0.045, q.segments),
    new THREE.MeshStandardMaterial({ color: 0x14110e, roughness: 0.7, metalness: 0.2 }),
  );
  dialBack.rotation.x = Math.PI / 2;
  dialBack.position.z = -0.024;
  dialGroup.add(dialBack);

  const dialMaps = new Map<string, THREE.CanvasTexture>();
  for (const option of dialOptions) {
    dialMaps.set(
      option.id,
      makeDialTexture(baseDialDesign({ dial: option.hex, dialText: option.text }), q.dial),
    );
  }
  const faceMaterial = enamelMaterial(q.dial);
  faceMaterial.map = dialMaps.get(dialOptions[0].id) ?? null;
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.884, q.segments), faceMaterial);
  face.position.z = 0.001;
  dialGroup.add(face);

  const markerGroups = new Map<string, THREE.Group>();
  for (const option of markerOptions) {
    const group = buildIndices(baseDialDesign({ markers: option.id }), polishedMaterial, q.segments);
    group.visible = false;
    markerGroups.set(option.id, group);
    dialGroup.add(group);
  }

  const meridian = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.3, 0.005), meridianMaterial);
  meridian.name = "meridian";
  meridian.position.set(0, 0.6, 0.006);
  dialGroup.add(meridian);
  root.add(dialGroup);

  const hands = new THREE.Group();
  hands.name = "hands";
  const { group: handGroup, secondHand } = buildHands(baseDialDesign(), polishedMaterial, goldMaterial);
  hands.add(handGroup);
  hands.position.z = 0.012;
  root.add(hands);

  const crystal = buildCrystal(q.segments, q.shadow > 0);
  root.add(crystal);

  const strapGroups = new Map<string, THREE.Group>();
  for (const option of strapOptions) {
    const group = new THREE.Group();
    buildStrap(
      group,
      baseDialDesign({ strap: option.style, strapColor: option.color, caseMetal: "steel" }),
      metalMaterial,
      q,
    );
    if (option.style === "bracelet") {
      group.traverse((child) => {
        if (child instanceof THREE.Mesh) child.material = polishedMaterial;
      });
    }
    group.visible = false;
    strapGroups.set(option.id, group);
    root.add(group);
  }

  const movement = new THREE.Group();
  movement.name = "movement";
  const calibre = buildMovement(baseDialDesign(), q);
  movement.add(calibre.group);
  root.add(movement);

  const caseback = makeCasebackTexture(Math.min(512, q.dial));
  const casebackMesh = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, q.segments),
    new THREE.MeshStandardMaterial({
      map: caseback.texture,
      metalness: 0.9,
      roughness: 0.46,
      envMapIntensity: 0.9,
    }),
  );
  casebackMesh.position.z = -0.299;
  casebackMesh.rotation.y = Math.PI;
  root.add(casebackMesh);

  let engraving = "";

  const apply = (state: ConfiguratorState) => {
    const finish = METALS[state.case] ?? METALS.steel;
    for (const material of [metalMaterial, polishedMaterial, matteMetal]) {
      material.color.setHex(finish.color);
    }
    metalMaterial.roughness = finish.roughness;
    polishedMaterial.roughness = Math.max(0.06, finish.roughness - 0.09);
    polishedMaterial.envMapIntensity = finish.env + 0.15;
    metalMaterial.envMapIntensity = finish.env;
    matteMetal.roughness = state.case === "black" ? 0.42 : 0.52;
    matteMetal.envMapIntensity = state.case === "black" ? 0.8 : 0.7;

    const design = dialOptions.find((option) => option.id === state.dial);
    setBezel(
      state.case === "black"
        ? "ceramic"
        : state.case === "steel" && state.strap === "bracelet-steel"
          ? "tachymeter"
          : "fluted",
    );
    const map = dialMaps.get(state.dial) ?? dialMaps.get(dialOptions[0].id);
    if (map && faceMaterial.map !== map) {
      faceMaterial.map = map;
      faceMaterial.needsUpdate = true;
    }
    if (design) faceMaterial.userData.dialId = design.id;

    for (const [id, group] of markerGroups) group.visible = id === state.markers;
    for (const [id, group] of strapGroups) group.visible = id === state.strap;

    const text = state.engraving.trim();
    if (text !== engraving) {
      engraving = text;
      caseback.draw(text);
    }
  };

  apply({
    case: "steel",
    dial: dialOptions[0].id,
    markers: markerOptions[0].id,
    strap: strapOptions[0].id,
    engraving: "",
  });

  return {
    root,
    materials: { metal: metalMaterial, polished: polishedMaterial },
    apply,
    tick: (elapsed: number) => {
      secondHand.rotation.z = -((elapsed / 60) * Math.PI * 2) % (Math.PI * 2);
      calibre.tick(elapsed);
    },
    dispose: () => {
      disposeTree(root);
      for (const map of dialMaps.values()) map.dispose();
      caseback.texture.dispose();
      metalMaterial.dispose();
      polishedMaterial.dispose();
      matteMetal.dispose();
      goldMaterial.dispose();
      meridianMaterial.dispose();
    },
  };
}

function baseDialDesign(overrides: Partial<WatchDesign> = {}): WatchDesign {
  return {
    caseMetal: "steel",
    dial: dialOptions[0].hex,
    dialText: dialOptions[0].text,
    markers: "baton",
    hands: "dauphine",
    bezel: "fluted",
    strap: "leather",
    strapColor: "#2a1f18",
    ...overrides,
  };
}

function disposeTree(object: THREE.Object3D) {
  // Materials are shared across meshes and owned by the model, so only the
  // geometry each mesh carries is released here.
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) child.geometry.dispose();
  });
}
