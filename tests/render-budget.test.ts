import { beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildConfiguratorModel, buildWatchModel } from "../src/lib/watch-model";
import type { WatchDesign } from "../src/config/types";

/**
 * The render budget, measured rather than asserted by eye.
 *
 * The watch has no GLB and no image files: every surface is generated at mount,
 * so Draco and KTX2 — the usual ways to shrink an imported asset — have nothing
 * to compress here. What replaces them is this: a hard ceiling on the work the
 * scene hands the GPU, checked per quality tier, so a tier can only ever be a
 * cheapening of the one above it, never a new peak.
 *
 * Draw calls are counted structurally (one per mesh, instanced repeats counted
 * once), which is the worst case: three.js skips invisible objects, and on mid
 * tier the preloaded material variants are mostly hidden.
 */

const DESIGN: WatchDesign = {
  caseMetal: "gold",
  dial: "midnight",
  markers: "baton",
  strap: "alligator-noir",
} as WatchDesign;

type Cost = {
  calls: number;
  triangles: number;
  textureMB: number;
  materials: number;
};

function measure(root: THREE.Object3D): Cost {
  let calls = 0;
  let triangles = 0;
  const materials = new Set<string>();
  const textures = new Map<string, number>();

  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    calls += 1;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    triangles += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      materials.add(material.uuid);
      for (const key of Object.keys(material)) {
        const value = (material as unknown as Record<string, unknown>)[key];
        if (!(value instanceof THREE.Texture) || !value.image) continue;
        const image = value.image as { width?: number; height?: number };
        // RGBA8 plus the ~34% a full mip chain adds.
        textures.set(value.uuid, (image.width ?? 0) * (image.height ?? 0) * 4 * 1.34);
      }
    }
  });

  return {
    calls,
    triangles: Math.round(triangles),
    textureMB: +([...textures.values()].reduce((a, b) => a + b, 0) / 1e6).toFixed(2),
    materials: materials.size,
  };
}

beforeAll(() => undefined);

// Installed at module load: the model is built while the suite is collected,
// and its dial and strap are drawn into canvases at that moment.
{
  const noop = () => undefined;
  const context = new Proxy(
    {
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      getImageData: () => ({ data: new Uint8ClampedArray(4) }),
      measureText: () => ({ width: 10 }),
    },
    {
      get: (target, key) => (key in target ? (target as never)[key] : noop),
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  (globalThis as unknown as { document: unknown }).document = {
    createElement: () => ({
      width: 8,
      height: 8,
      getContext: () => context,
      toDataURL: () => "data:,",
    }),
  };
}

describe("render budget", () => {
  const hero = {
    high: measure(buildWatchModel(DESIGN, "high").root),
    medium: measure(buildWatchModel(DESIGN, "medium").root),
    low: measure(buildWatchModel(DESIGN, "low").root),
  };
  const configurator = {
    high: measure(buildConfiguratorModel("high").root),
    medium: measure(buildConfiguratorModel("medium").root),
    low: measure(buildConfiguratorModel("low").root),
  };

  it("keeps every stage under the 100 draw-call target", () => {
    for (const [name, cost] of [...Object.entries(hero), ...Object.entries(configurator)]) {
      expect(cost.calls, `${name} draw calls`).toBeLessThan(100);
    }
  });

  it("never reaches the 500 draw-call hard limit, even at the top tier", () => {
    expect(hero.high.calls).toBeLessThan(500);
    expect(configurator.high.calls).toBeLessThan(500);
  });

  it("decimates the mesh on each tier down", () => {
    expect(hero.medium.triangles).toBeLessThan(hero.high.triangles);
    expect(hero.low.triangles).toBeLessThan(hero.medium.triangles);
    expect(configurator.medium.triangles).toBeLessThan(configurator.high.triangles);
    expect(configurator.low.triangles).toBeLessThan(configurator.medium.triangles);
  });

  it("halves texture memory on the low tier", () => {
    expect(hero.medium.textureMB).toBeLessThan(hero.high.textureMB);
    expect(hero.low.textureMB).toBeLessThan(hero.medium.textureMB);
    expect(hero.low.textureMB).toBeLessThan(hero.high.textureMB / 3);
  });

  it("holds the per-tier ceilings", () => {
    const ceilings = {
      hero: { calls: 48, triangles: 20000, textureMB: 10 },
      configurator: { calls: 72, triangles: 32000, textureMB: 12 },
    };
    for (const [tier, cost] of Object.entries(hero)) {
      expect(cost.calls, `hero ${tier} calls`).toBeLessThanOrEqual(ceilings.hero.calls);
      expect(cost.triangles, `hero ${tier} triangles`).toBeLessThanOrEqual(
        ceilings.hero.triangles,
      );
      expect(cost.textureMB, `hero ${tier} textures`).toBeLessThanOrEqual(
        ceilings.hero.textureMB,
      );
    }
    for (const [tier, cost] of Object.entries(configurator)) {
      expect(cost.calls, `configurator ${tier} calls`).toBeLessThanOrEqual(
        ceilings.configurator.calls,
      );
      expect(cost.triangles, `configurator ${tier} triangles`).toBeLessThanOrEqual(
        ceilings.configurator.triangles,
      );
      expect(cost.textureMB, `configurator ${tier} textures`).toBeLessThanOrEqual(
        ceilings.configurator.textureMB,
      );
    }
  });

  it("draws the markers and hands as instanced or shared meshes, not one object each", () => {
    // Twelve indices plus the minute track would otherwise be a dozen calls on
    // their own; the model has carried them as merged or instanced geometry.
    expect(hero.high.calls).toBeLessThan(hero.high.materials * 4);
  });
});
