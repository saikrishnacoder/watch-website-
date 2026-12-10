import { describe, expect, it } from "vitest";
import { ShaderLib } from "three";
import { enamelMaterial, guillocheNormal } from "../src/lib/watch-model";

describe("guilloché relief", () => {
  const samples: [number, number][] = [
    [0, 0],
    [0.12, -0.3],
    [0.55, 0.42],
    [-0.71, 0.18],
    [0.03, 0.93],
  ];

  it("returns a unit normal on the dial", () => {
    for (const [u, v] of samples) {
      const [nx, ny, nz] = guillocheNormal(u, v);
      expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 6);
    }
  });

  it("tilts the normal away from flat: the cut is real relief", () => {
    const offAxis = samples.filter(([u, v]) => Math.hypot(u, v) > 0.1);
    const tilts = offAxis.map(([u, v]) => {
      const [nx, ny, nz] = guillocheNormal(u, v);
      expect(nz).toBeLessThan(0.9999);
      return Math.hypot(nx, ny);
    });
    // A flat, printed dial would give zero tilt everywhere.
    expect(Math.max(...tilts)).toBeGreaterThan(0.05);
  });

  it("varies across the dial so the highlight travels as the light moves", () => {
    const a = guillocheNormal(0.2, 0.3)[0];
    const b = guillocheNormal(0.26, 0.3)[0];
    const c = guillocheNormal(0.2, 0.36)[0];
    expect(a).not.toBeCloseTo(b, 3);
    expect(a).not.toBeCloseTo(c, 3);
  });

  it("turns with the dial: equal radii, different angles, different normals", () => {
    const r = 0.62;
    const at = (deg: number) => {
      const rad = (deg * Math.PI) / 180;
      return guillocheNormal(Math.cos(rad) * r, Math.sin(rad) * r);
    };
    const a = at(20);
    const b = at(200);
    expect(a[0]).not.toBeCloseTo(b[0], 3);
    // Above and below the 3–9 line are cut in the opposite hand.
    expect(Math.sign(at(10)[1])).toBe(-Math.sign(at(-10)[1]));
  });
});

describe("grand feu enamel", () => {
  it("is pigment under a fired glaze, not a metal disc", () => {
    const material = enamelMaterial(1024);
    expect(material).toBeInstanceOf(Object);
    expect(material.metalness).toBe(0);
    expect(material.roughness).toBeGreaterThan(0.2);
    expect(material.clearcoat).toBe(1);
    expect(material.clearcoatRoughness).toBeLessThan(0.1);
    expect(material.ior).toBeCloseTo(1.52, 2);
    expect(material.normalScale.x).toBeGreaterThan(0);
  });

  it("keeps the colour layer blurrier than the glaze", () => {
    const material = enamelMaterial(768);
    expect(material.roughness).toBeGreaterThan(material.clearcoatRoughness);
  });
});

describe("gold shimmer injection point", () => {
  // The shimmer is patched in as a string replacement anchored on the tone
  // mapping include. If a three.js bump renames or moves that include the
  // glint disappears silently, so the anchor is pinned here.
  it("sits in linear light, before ACES, on every gold shader", () => {
    for (const shader of [ShaderLib.standard, ShaderLib.physical]) {
      const fragment = shader.fragmentShader;
      expect(fragment).toContain("#include <tonemapping_fragment>");
      expect(fragment.indexOf("#include <tonemapping_fragment>")).toBeLessThan(
        fragment.indexOf("#include <colorspace_fragment>"),
      );
    }
  });
});
