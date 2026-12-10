import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  STUDIO_HDRI_LOBES,
  easeOutExpo,
  installStudioLights,
  springStep,
  studioHdriData,
} from "../src/lib/watch-studio";

describe("opening dolly curve", () => {
  it("starts at zero and lands exactly on one", () => {
    expect(easeOutExpo(0)).toBe(0);
    expect(easeOutExpo(1)).toBe(1);
    expect(easeOutExpo(2)).toBe(1);
  });

  it("is front-loaded and never overshoots", () => {
    let previous = -1;
    for (let i = 0; i <= 40; i += 1) {
      const value = easeOutExpo(i / 40);
      expect(value).toBeGreaterThanOrEqual(previous);
      expect(value).toBeLessThanOrEqual(1);
      previous = value;
    }
    // Most of the pull-back is done in the first third of the 2.5 s.
    expect(easeOutExpo(1 / 3)).toBeGreaterThan(0.85);
  });
});

describe("damped spring float", () => {
  it("carries momentum past the target before settling", () => {
    const spring = { value: 0, velocity: 1 };
    let crossed = false;
    for (let i = 0; i < 180; i += 1) {
      springStep(spring, 0, 22, 5.4, 1 / 60);
      if (spring.value < 0) crossed = true;
    }
    expect(crossed).toBe(true);
    expect(Math.abs(spring.value)).toBeLessThan(0.01);
  });

  it("stays stable on a long frame", () => {
    const spring = { value: 0, velocity: 4 };
    for (let i = 0; i < 60; i += 1) springStep(spring, 0, 40, 6, 0.25);
    expect(Number.isFinite(spring.value)).toBe(true);
    expect(Math.abs(spring.value)).toBeLessThan(1);
  });
});

describe("procedural studio HDRI", () => {
  const width = 128;
  const height = 64;

  it("is genuine HDR: the softboxes exceed display white", () => {
    const data = studioHdriData(width, height);
    expect(data.length).toBe(width * height * 4);
    let max = 0;
    for (let i = 0; i < data.length; i += 4) max = Math.max(max, data[i], data[i + 1], data[i + 2]);
    expect(max).toBeGreaterThan(10);
  });

  it("holds a key, a fill and a rim, each brighter than the cyclorama", () => {
    const roles = STUDIO_HDRI_LOBES.map((lobe) => lobe.role);
    expect(roles).toContain("key");
    expect(roles).toContain("fill");
    expect(roles).toContain("rim");

    const data = studioHdriData(width, height);
    const luma = (u: number, v: number) => {
      const x = Math.min(width - 1, Math.floor(u * width));
      const y = Math.min(height - 1, Math.floor(v * height));
      const i = (y * width + x) * 4;
      return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    };
    for (const role of ["key", "fill", "rim"] as const) {
      const lobe = STUDIO_HDRI_LOBES.find((entry) => entry.role === role)!;
      expect(luma(lobe.u, lobe.v)).toBeGreaterThan(1);
    }
    // The dark surround is the reason the reflections read at all.
    expect(luma(0.5, 0.62)).toBeLessThan(0.2);
  });
});

describe("three-point rig", () => {
  it("installs a key, a fill and a rim as separate lights", () => {
    const scene = new THREE.Scene();
    const lights = installStudioLights(scene);
    expect(scene.children).toHaveLength(3);
    expect(new Set([lights.key, lights.fill, lights.rim]).size).toBe(3);
    expect(lights.key.intensity).toBeGreaterThan(lights.fill.intensity);
    expect(lights.key.getWorldPosition(new THREE.Vector3()).y).toBeGreaterThan(
      lights.fill.getWorldPosition(new THREE.Vector3()).y,
    );
    expect(lights.rim.position.z).toBeLessThan(0);
  });
});
