import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, caseOptions, dialOptions, markerOptions, strapOptions, type ConfiguratorState } from "../src/data/configurator";

/**
 * The material swap is the difference between a toy and a sales tool, so it is
 * checked on the real scene graph: the same watch, the same materials, only the
 * finish changes. A canvas stub is enough because the model never asks the GPU
 * for anything at build time.
 */
const canvasStub = () => {
  const context = new Proxy(
    {},
    {
      get(_target, property) {
        if (property === "measureText") return () => ({ width: 8 });
        if (property === "createLinearGradient" || property === "createRadialGradient") {
          return () => ({ addColorStop() {} });
        }
        if (property === "canvas") return { width: 0, height: 0 };
        return () => {};
      },
    },
  );
  return {
    width: 0,
    height: 0,
    style: {},
    getContext: () => context,
  };
};

let buildConfiguratorModel: typeof import("../src/lib/watch-model").buildConfiguratorModel;

beforeAll(async () => {
  (globalThis as unknown as { document?: unknown }).document = {
    createElement: () => canvasStub(),
  };
  ({ buildConfiguratorModel } = await import("../src/lib/watch-model"));
});

afterAll(() => {
  delete (globalThis as unknown as { document?: unknown }).document;
});

type Scene = ReturnType<typeof buildConfiguratorModel>;
type Three = typeof import("three");

const snapshot = (scene: Scene, THREE: Three) => {
  const meshes: string[] = [];
  const materials = new Map<string, string>();
  scene.root.traverse((object) => {
    const mesh = object as import("three").Mesh;
    if (!mesh.isMesh) return;
    meshes.push(mesh.uuid);
    const material = mesh.material as import("three").MeshStandardMaterial;
    if (material && material.uuid) materials.set(material.uuid, `#${material.color.getHexString()}`);
  });
  return { meshes: meshes.sort(), materials, children: scene.root.children.length };
};

describe("configurator scene", () => {
  it("swaps a finish in place, without rebuilding the watch", async () => {
    const THREE = await import("three");
    const scene = buildConfiguratorModel("low");
    const gold: ConfiguratorState = { ...DEFAULT_CONFIG, case: "gold" };
    const steel: ConfiguratorState = { ...DEFAULT_CONFIG, case: "steel" };

    scene.apply(steel);
    const before = snapshot(scene, THREE);
    scene.apply(gold);
    const after = snapshot(scene, THREE);

    // The same objects: nothing was re-instantiated, nothing was added.
    expect(after.meshes).toEqual(before.meshes);
    expect(after.children).toBe(before.children);
    expect([...after.materials.keys()].sort()).toEqual([...before.materials.keys()].sort());

    // Only the finish changed.
    const changed = [...before.materials].filter(([id, color]) => after.materials.get(id) !== color);
    expect(changed.length).toBeGreaterThan(0);

    // Switching back returns the steel finish, still on the same materials.
    scene.apply(steel);
    const back = snapshot(scene, THREE);
    expect(back.meshes).toEqual(before.meshes);
    expect([...back.materials].sort()).toEqual([...before.materials].sort());
  });

  it("has every option already in the graph, so a selection only toggles", () => {
    const scene = buildConfiguratorModel("low");
    const ids = (object: import("three").Object3D) => {
      const out: string[] = [];
      object.traverse((child) => out.push(child.uuid));
      return out.sort();
    };
    const before = ids(scene.root);
    for (const row of caseOptions) scene.apply({ ...DEFAULT_CONFIG, case: row.id });
    for (const row of dialOptions) scene.apply({ ...DEFAULT_CONFIG, dial: row.id });
    for (const row of markerOptions) scene.apply({ ...DEFAULT_CONFIG, markers: row.id });
    for (const row of strapOptions) scene.apply({ ...DEFAULT_CONFIG, strap: row.id });
    expect(ids(scene.root)).toEqual(before);
  });
});
