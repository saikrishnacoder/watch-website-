/**
 * The four-act choreography, as data.
 *
 * Everything a frame needs is a pure function of scroll progress, so the same
 * numbers drive the 3D stage, the copy reveals and the progress rail — and the
 * behaviour can be tested without a GPU. Coordinates are in the watch's own
 * frame: x right, y up the dial, z out of the crystal.
 *
 *   Act I   The Meridian      0.00 – 0.25   macro push into the gold line at 12
 *   Act II  The Measure       0.25 – 0.65   exploded view, camera orbits 30°
 *   Act III The Escapement    0.65 – 0.85   extreme macro on balance + hairspring
 *   Act IV  The Inheritance   0.85 – 1.00   pull back to a still life on the bench
 */

export type Vec3 = readonly [number, number, number];

export type JourneyActId = "meridian" | "measure" | "escapement" | "inheritance";

export type JourneyAct = {
  id: JourneyActId;
  numeral: string;
  name: string;
  start: number;
  end: number;
};

export const ACTS: readonly JourneyAct[] = [
  { id: "meridian", numeral: "I", name: "The Meridian", start: 0, end: 0.25 },
  { id: "measure", numeral: "II", name: "The Measure", start: 0.25, end: 0.65 },
  { id: "escapement", numeral: "III", name: "The Escapement", start: 0.65, end: 0.85 },
  { id: "inheritance", numeral: "IV", name: "The Inheritance", start: 0.85, end: 1 },
];

export const ACT_IDS = ACTS.map((act) => act.id);

/** Which part of the watch a camera key is measured from. */
export type JourneyAnchor = "root" | "balance";

export type CameraKey = {
  /** Progress at which this key sits exactly. */
  at: number;
  anchor: JourneyAnchor;
  position: Vec3;
  target: Vec3;
  fov: number;
  /** Turn of the whole watch about its axis, radians. */
  spin: number;
  /** Slight tip of the watch, radians. */
  tilt: number;
  /** 0 assembled, 1 fully opened into case / dial / movement / strap. */
  explode: number;
  /** Weight of the procedural guilloché field behind the watch. */
  guilloche: number;
  /** Scan of the final light across the meridian, 0 before Act IV. */
  sweep: number;
};

export type CameraPath = readonly CameraKey[];

const key = (value: Omit<CameraKey, "anchor"> & { anchor?: JourneyAnchor }): CameraKey => ({
  anchor: "root",
  ...value,
});

/**
 * Desktop: a 16:9 frame that can hold a macro detail and then the whole case.
 * The orbit through Act II is 30° of yaw, so the exploded stack shows its depth.
 */
export const DESKTOP_PATH: CameraPath = [
  key({
    at: 0,
    position: [0.06, 0.86, 1.28],
    target: [0, 0.72, 0.04],
    fov: 30,
    spin: -0.1,
    tilt: 0.04,
    explode: 0,
    guilloche: 0.65,
    sweep: 0,
  }),
  key({
    at: 0.12,
    position: [0.02, 0.66, 0.46],
    target: [0, 0.62, 0.02],
    fov: 26,
    spin: -0.06,
    tilt: 0.02,
    explode: 0,
    guilloche: 0.9,
    sweep: 0,
  }),
  key({
    at: 0.25,
    position: [0.4, 0.78, 1.7],
    target: [0, 0.36, 0],
    fov: 32,
    spin: 0,
    tilt: 0.05,
    explode: 0.08,
    guilloche: 0.55,
    sweep: 0,
  }),
  key({
    at: 0.36,
    position: [1.95, 1.12, 3.15],
    target: [0, 0.26, 0],
    fov: 34,
    spin: 0.16,
    tilt: 0.16,
    explode: 1,
    guilloche: 0.3,
    sweep: 0,
  }),
  key({
    at: 0.5,
    position: [2.65, 0.42, 2.5],
    target: [0, 0.2, 0],
    fov: 34,
    spin: 0.4,
    tilt: 0.1,
    explode: 1,
    guilloche: 0.18,
    sweep: 0,
  }),
  key({
    at: 0.64,
    position: [1.15, -0.32, 3.4],
    target: [0, 0.14, 0],
    fov: 33,
    spin: 0.524,
    tilt: -0.02,
    explode: 1,
    guilloche: 0.12,
    sweep: 0,
  }),
  // The dive: the movement is exposed by the explosion, so the balance is
  // reachable from the front without passing through the dial.
  key({
    at: 0.7,
    anchor: "balance",
    position: [0.18, 0.3, 1.55],
    target: [0, 0, 0],
    fov: 30,
    spin: 0.6,
    tilt: 0.1,
    explode: 1,
    guilloche: 0,
    sweep: 0,
  }),
  key({
    at: 0.76,
    anchor: "balance",
    position: [0.08, 0.17, 0.92],
    target: [0, 0, 0],
    fov: 28,
    spin: 0.68,
    tilt: 0.06,
    explode: 1,
    guilloche: 0,
    sweep: 0,
  }),
  key({
    at: 0.85,
    anchor: "balance",
    position: [-0.16, 0.2, 1.05],
    target: [0, 0, 0],
    fov: 29,
    spin: 0.72,
    tilt: 0.04,
    explode: 0.92,
    guilloche: 0,
    sweep: 0.1,
  }),
  key({
    at: 0.93,
    position: [0.95, 0.5, 4.1],
    target: [0, 0.02, 0],
    fov: 32,
    spin: 0.34,
    tilt: 0.03,
    explode: 0.35,
    guilloche: 0.25,
    sweep: 0.6,
  }),
  key({
    at: 1,
    position: [0.62, 0.32, 5.15],
    target: [0, -0.06, 0],
    fov: 31,
    spin: 0.12,
    tilt: 0.02,
    explode: 0,
    guilloche: 0.34,
    sweep: 1,
  }),
];

/**
 * Mobile: the same four acts on a tall, narrow frame. The camera sits further
 * out at every key so the case is never cropped, the pull-back is slower, and
 * the extreme escapement macro is replaced by a measured close-up — a phone
 * GPU keeps its pixels for the case rather than for a hairspring.
 */
export const MOBILE_PATH: CameraPath = [
  key({
    at: 0,
    position: [0.08, 1.02, 2.5],
    target: [0, 0.7, 0.04],
    fov: 30,
    spin: -0.1,
    tilt: 0.05,
    explode: 0,
    guilloche: 0.6,
    sweep: 0,
  }),
  key({
    at: 0.12,
    position: [0.03, 0.78, 1.35],
    target: [0, 0.64, 0.02],
    fov: 28,
    spin: -0.06,
    tilt: 0.02,
    explode: 0,
    guilloche: 0.85,
    sweep: 0,
  }),
  key({
    at: 0.25,
    position: [0.5, 1.05, 3.1],
    target: [0, 0.5, 0],
    fov: 33,
    spin: 0,
    tilt: 0.06,
    explode: 0.08,
    guilloche: 0.5,
    sweep: 0,
  }),
  key({
    at: 0.38,
    position: [2.35, 1.5, 4.6],
    target: [0, 0.16, 0],
    fov: 36,
    spin: 0.16,
    tilt: 0.14,
    explode: 1,
    guilloche: 0.28,
    sweep: 0,
  }),
  key({
    at: 0.52,
    position: [3.15, 0.7, 4.2],
    target: [0, 0.1, 0],
    fov: 36,
    spin: 0.4,
    tilt: 0.08,
    explode: 1,
    guilloche: 0.16,
    sweep: 0,
  }),
  key({
    at: 0.64,
    position: [1.9, -0.4, 4.6],
    target: [0, 0.08, 0],
    fov: 35,
    spin: 0.524,
    tilt: -0.02,
    explode: 1,
    guilloche: 0.1,
    sweep: 0,
  }),
  // No dive: a close reading of the movement from a hand's distance.
  key({
    at: 0.74,
    position: [0.95, 0.15, 2.55],
    target: [0, 0.02, 0],
    fov: 32,
    spin: 0.62,
    tilt: 0.05,
    explode: 1,
    guilloche: 0,
    sweep: 0,
  }),
  key({
    at: 0.85,
    position: [0.72, -0.05, 2.75],
    target: [0, 0, 0],
    fov: 33,
    spin: 0.68,
    tilt: 0.03,
    explode: 0.92,
    guilloche: 0,
    sweep: 0.12,
  }),
  key({
    at: 0.93,
    position: [0.9, 0.6, 5.4],
    target: [0, 0.02, 0],
    fov: 33,
    spin: 0.32,
    tilt: 0.03,
    explode: 0.32,
    guilloche: 0.22,
    sweep: 0.6,
  }),
  key({
    at: 1,
    position: [0.5, 0.42, 7.1],
    target: [0, -0.05, 0],
    fov: 32,
    spin: 0.1,
    tilt: 0.02,
    explode: 0,
    guilloche: 0.3,
    sweep: 1,
  }),
];

export type PathKind = "wide" | "narrow";

export const pathsFor = (kind: PathKind): CameraPath =>
  kind === "narrow" ? MOBILE_PATH : DESKTOP_PATH;

export function actAt(progress: number): JourneyAct {
  const value = Math.min(1, Math.max(0, progress || 0));
  for (const act of ACTS) {
    if (value < act.end) return act;
  }
  return ACTS[ACTS.length - 1];
}

/** How far through its own act the story is, 0 → 1. */
export function actProgress(progress: number): number {
  const act = actAt(progress);
  const span = act.end - act.start || 1;
  return Math.min(1, Math.max(0, (progress - act.start) / span));
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

/** Ease between keys: weighted at both ends, so a move starts and settles. */
const glide = (t: number) => t * t * (3 - 2 * t);

/**
 * The camera pose at `progress`, interpolated between the two keys that
 * bracket it. Anchors are carried through untouched; the stage resolves them
 * against the live model.
 */
export function sampleKeyframes(path: CameraPath, progress: number): CameraKey {
  const value = Math.min(1, Math.max(0, progress || 0));
  if (value <= path[0].at) return path[0];
  const last = path[path.length - 1];
  if (value >= last.at) return last;
  let index = 0;
  for (let i = 0; i < path.length - 1; i += 1) {
    if (value >= path[i].at && value <= path[i + 1].at) {
      index = i;
      break;
    }
  }
  const from = path[index];
  const to = path[index + 1];
  const span = to.at - from.at || 1;
  const t = glide((value - from.at) / span);
  return {
    at: value,
    anchor: t < 0.5 ? from.anchor : to.anchor,
    position: lerpVec(from.position, to.position, t),
    target: lerpVec(from.target, to.target, t),
    fov: lerp(from.fov, to.fov, t),
    spin: lerp(from.spin, to.spin, t),
    tilt: lerp(from.tilt, to.tilt, t),
    explode: lerp(from.explode, to.explode, t),
    guilloche: lerp(from.guilloche, to.guilloche, t),
    sweep: lerp(from.sweep, to.sweep, t),
  };
}

/** How open the watch is at `progress`, 0 → 1. */
export const explodeAt = (progress: number, path: CameraPath = DESKTOP_PATH) =>
  sampleKeyframes(path, progress).explode;

/**
 * The light rig, as scroll: a key, a fill and a rim, keyed on the same progress
 * the camera reads. Lighting is not a state the stage switches into when an act
 * begins — it is sampled between keys, so dragging the scrollbar backwards
 * relights the frame backwards too.
 */
export type LightKey = {
  at: number;
  key: number;
  fill: number;
  rim: number;
};

export type LightState = { key: number; fill: number; rim: number };

export const LIGHT_KEYS: readonly LightKey[] = [
  // Act I — the macro: one tight key on the meridian, almost no fill.
  { at: 0, key: 1.7, fill: 0.45, rim: 1.0 },
  { at: 0.25, key: 1.9, fill: 0.5, rim: 1.2 },
  // Act II — the measure: broad and flat, so every plate reads at once.
  { at: 0.36, key: 2.15, fill: 0.62, rim: 1.85 },
  { at: 0.65, key: 2.35, fill: 0.55, rim: 1.7 },
  // Act III — the escapement: the fill drops out and the rim does the shaping.
  { at: 0.7, key: 2.55, fill: 0.3, rim: 1.4 },
  { at: 0.85, key: 2.4, fill: 0.4, rim: 1.5 },
  // Act IV — the inheritance: warm again, for the sweep to cross.
  { at: 1, key: 2.2, fill: 0.6, rim: 1.95 },
];

export function lightStateAt(progress: number): LightState {
  const value = Math.min(1, Math.max(0, progress || 0));
  if (value <= LIGHT_KEYS[0].at) {
    const first = LIGHT_KEYS[0];
    return { key: first.key, fill: first.fill, rim: first.rim };
  }
  const lastKey = LIGHT_KEYS[LIGHT_KEYS.length - 1];
  if (value >= lastKey.at) return { key: lastKey.key, fill: lastKey.fill, rim: lastKey.rim };
  let index = 0;
  for (let i = 0; i < LIGHT_KEYS.length - 1; i += 1) {
    if (value >= LIGHT_KEYS[i].at && value <= LIGHT_KEYS[i + 1].at) {
      index = i;
      break;
    }
  }
  const from = LIGHT_KEYS[index];
  const to = LIGHT_KEYS[index + 1];
  const t = glide((value - from.at) / (to.at - from.at || 1));
  return {
    key: lerp(from.key, to.key, t),
    fill: lerp(from.fill, to.fill, t),
    rim: lerp(from.rim, to.rim, t),
  };
}

/**
 * Act II, part by part: what the exploded stack names, in the order the case
 * opens. The stage draws a hairline from each of these to its own position in
 * the frame; the copy is one line, because the object is the diagram.
 */
export type ExplodedPartId = "crystal" | "bezel" | "dial" | "hands" | "movement";

export type ExplodedPart = {
  id: ExplodedPartId;
  label: string;
  spec: string;
};

export const EXPLODED_PARTS: readonly ExplodedPart[] = [
  { id: "crystal", label: "Crystal", spec: "Sapphire, 1.4 mm box section" },
  { id: "bezel", label: "Bezel", spec: "18k gold, bevelled by hand" },
  { id: "dial", label: "Dial", spec: "Grand feu enamel, guilloché" },
  { id: "hands", label: "Hands", spec: "Gold batons, blued seconds" },
  { id: "movement", label: "H-12", spec: "217 parts, 4 Hz, 72 h" },
];

/**
 * When the leaders belong on screen: in after the case has begun to open, out
 * before the dive onto the balance. Both edges are ramps, not switches.
 */
export function leaderOpacityAt(progress: number): number {
  const value = Math.min(1, Math.max(0, progress || 0));
  const inRamp = (value - 0.25) / 0.07;
  const outRamp = (0.65 - value) / 0.06;
  return Math.min(1, Math.max(0, Math.min(inRamp, outRamp)));
}

/**
 * The sound layer, as scroll: a room that opens a little for the mesure, and an
 * escapement that comes forward for its own act. Levels are 0 → 1 multipliers
 * for the two beds in `room-tone.ts`, sampled from the same progress the lens
 * reads, so the tick swells exactly when the balance is on screen.
 */
export type SoundLevel = { room: number; tick: number };

export function soundLevelAt(progress: number): SoundLevel {
  const at = Math.min(1, Math.max(0, progress || 0));
  const ramp = (from: number, to: number, t: number) => from + (to - from) * glide(t);
  // Room: quiet under the macro, a touch more air for the measure, then steady.
  let room: number;
  if (at <= 0.36) room = ramp(0.5, 0.66, at / 0.36);
  else if (at <= 0.7) room = ramp(0.66, 0.52, (at - 0.36) / 0.34);
  else room = ramp(0.52, 0.56, (at - 0.7) / 0.3);
  // Tick: present from the first frame, unmistakable in Act III, receding after.
  let tick: number;
  if (at <= 0.25) tick = ramp(0.12, 0.24, at / 0.25);
  else if (at <= 0.36) tick = ramp(0.24, 0.32, (at - 0.25) / 0.11);
  else if (at <= 0.7) tick = ramp(0.32, 1, (at - 0.36) / 0.34);
  else tick = ramp(1, 0.42, (at - 0.7) / 0.3);
  return { room, tick };
}

/**
 * A balance is described by its frequency, not its speed: 28,800 vibrations an
 * hour is 4 full oscillations a second, and that is what the escapement macro
 * turns at. Amplitude is in radians — near 4.2 at rest, which is the ~240° a
 * real balance swings.
 */
export const BALANCE_HZ = 4;
export const BALANCE_AMPLITUDE = 4.2;

export function balanceAngle(seconds: number, amplitude = BALANCE_AMPLITUDE) {
  return Math.sin(seconds * Math.PI * 2 * BALANCE_HZ) * amplitude;
}

/** Train wheels turn continuously; the ratio is what makes it plausible. */
export function gearAngle(seconds: number, turnsPerSecond: number) {
  return seconds * Math.PI * 2 * turnsPerSecond;
}

/** The hairspring opens and closes with the balance, a touch behind it. */
export function hairspringAngle(seconds: number) {
  return Math.sin(seconds * Math.PI * 2 * BALANCE_HZ - 0.6) * 0.35;
}

/**
 * Act III is only worth its cost where the GPU can resolve a hairspring: a
 * desktop frame, or a phone that reports enough memory. Everywhere else the
 * story keeps its measured close-up.
 */
export function wantsExtremeMacro(kind: PathKind, memory?: number) {
  if (kind === "wide") return true;
  return typeof memory === "number" && memory >= 6;
}
