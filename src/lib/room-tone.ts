import { soundLevelAt } from "./journey";

/**
 * Room tone and tick for the stage: a filtered noise floor and a slow
 * escapement tick. Browsers only start audio from a gesture, so nothing is
 * created until the visitor presses the sound control; nothing plays by itself.
 *
 * `setProgress` is how the story drives it: the tick and the room are two beds
 * whose levels are sampled from the same scroll progress as the camera, so the
 * escapement comes forward exactly while the balance is on screen.
 */
export type RoomTone = { stop: () => void; setProgress: (value: number) => void };

const TICK_MS = 250;

export function startRoomTone(): RoomTone | null {
  const Context =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;

  const context = new Context();
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  master.gain.linearRampToValueAtTime(0.05, context.currentTime + 1.8);

  // Two seconds of brown noise, looped and filtered down to a room.
  const frames = context.sampleRate * 2;
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  let drift = 0;
  for (let i = 0; i < frames; i++) {
    drift = (drift + (Math.random() - 0.5) * 0.02) * 0.985;
    data[i] = drift;
  }
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const low = context.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 420;
  const bed = context.createGain();
  bed.gain.value = 0.55;
  noise.connect(low).connect(bed).connect(master);
  noise.start();

  // Levels of the two beds, kept here and read on every tick. They follow the
  // scroll with a short ramp instead of jumping, so a fast scroll is a swell
  // and not a click.
  let tickLevel = 0.18;
  let level = 0.18;
  const tick = () => {
    const at = context.currentTime;
    const osc = context.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(2050 + level * 380, at);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(0.012 + level * 0.1, at + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0002, at + 0.06);
    osc.connect(envelope).connect(master);
    osc.start(at);
    osc.stop(at + 0.08);
  };
  const interval = window.setInterval(() => {
    // Ease the live level toward the story's target without an accumulator.
    level += (tickLevel - level) * 0.25;
    tick();
  }, TICK_MS);
  void context.resume();

  return {
    setProgress: (value: number) => {
      const { room, tick: tickTarget } = soundLevelAt(value);
      tickLevel = tickTarget;
      const at = context.currentTime;
      bed.gain.cancelScheduledValues(at);
      bed.gain.setValueAtTime(bed.gain.value, at);
      bed.gain.linearRampToValueAtTime(room, at + 0.4);
    },
    stop: () => {
      window.clearInterval(interval);
      const at = context.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(master.gain.value, at);
      master.gain.linearRampToValueAtTime(0, at + 0.4);
      window.setTimeout(() => void context.close(), 600);
    },
  };
}
