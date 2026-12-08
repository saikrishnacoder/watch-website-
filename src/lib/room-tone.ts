/**
 * Room tone and tick for the stage: a filtered noise floor and a slow
 * escapement tick. Browsers only start audio from a gesture, so nothing is
 * created until the visitor presses the sound control; nothing plays by itself.
 */
export type RoomTone = { stop: () => void };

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

  const tick = () => {
    const at = context.currentTime;
    const osc = context.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(2200, at);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(0.09, at + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0002, at + 0.06);
    osc.connect(envelope).connect(master);
    osc.start(at);
    osc.stop(at + 0.08);
  };
  const interval = window.setInterval(tick, TICK_MS);
  void context.resume();

  return {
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
