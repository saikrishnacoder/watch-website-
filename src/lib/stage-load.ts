/**
 * Real load telemetry for a WebGL stage.
 *
 * A stage reports each milestone it actually reaches — engine chunk, studio
 * environment, model, first drawn frame — and the branded loader reads them.
 * Nothing here is a timer pretending to be work: every number below is the
 * floor for a phase that has genuinely completed.
 *
 * Kept free of three.js so a component that shows the loader never pulls the
 * renderer into its own chunk.
 */

export type StagePhase = "engine" | "environment" | "model" | "frame";

export type StageProgress = {
  percent: number;
  label: string;
  ready: boolean;
};

const FLOOR: Record<StagePhase, number> = {
  engine: 18,
  environment: 52,
  model: 82,
  frame: 96,
};

const LABEL: Record<StagePhase, string> = {
  engine: "Waking the calibre",
  environment: "Lighting the vitrine",
  model: "Turning the case",
  frame: "Composing the frame",
};

const READY: StageProgress = { percent: 100, label: "Ready", ready: false };
READY.ready = true;

let current: StageProgress = { percent: 0, label: LABEL.engine, ready: false };
const listeners = new Set<(value: StageProgress) => void>();

function emit(next: StageProgress) {
  current = next;
  for (const listener of listeners) listener(current);
}

/** The stage reached `phase`, or finished its first frame. Monotonic. */
export function reportStage(phase: StagePhase | "ready") {
  if (phase === "ready") {
    if (!current.ready) emit(READY);
    return;
  }
  if (current.ready) return;
  const percent = FLOOR[phase];
  if (percent <= current.percent) return;
  emit({ percent, label: LABEL[phase], ready: false });
}

/** A new stage is mounting; its own milestones start from zero again. */
export function resetStage() {
  if (current.percent === 0 && !current.ready) return;
  emit({ percent: 0, label: LABEL.engine, ready: false });
}

export function readStage(): StageProgress {
  return current;
}

export function subscribeStage(listener: (value: StageProgress) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Run `task` once the browser is idle after the current paint — the earliest
 * moment at which building a WebGL scene cannot delay the page a visitor reads.
 */
export function scheduleAfterPaint(task: () => void) {
  const idle = (
    globalThis as unknown as {
      requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
    }
  ).requestIdleCallback;
  const cancelIdle = (
    globalThis as unknown as { cancelIdleCallback?: (id: number) => void }
  ).cancelIdleCallback;
  let cancelled = false;
  const run = () => {
    if (!cancelled) task();
  };
  const handle = idle ? idle(run, { timeout: 1200 }) : window.setTimeout(run, 180);
  return () => {
    cancelled = true;
    if (idle && cancelIdle) cancelIdle(handle);
    else window.clearTimeout(handle);
  };
}
