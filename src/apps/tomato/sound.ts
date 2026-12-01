/** Small synthesized sounds (no audio files). The context starts on the first user gesture. */
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noise: AudioBuffer | null = null;

export function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      // A gentle limiter so a hard shake can't clip.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 8;
      out = ctx.createGain();
      out.gain.value = 0.9;
      out.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.25), ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

const ready = () => (ctx && out && ctx.state === 'running' ? ctx : null);

function tone(freq: number, at: number, dur: number, gain = 0.12, type: OscillatorType = 'sine') {
  const c = ready();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = c.currentTime + at;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function burst(at: number, dur: number, gain: number, filter: BiquadFilterType, freq: number, q = 1) {
  const c = ready();
  if (!c || !noise) return;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  const t = c.currentTime + at;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out!);
  src.start(t, Math.random() * 0.05);
  src.stop(t + dur + 0.02);
}

/** Session finished. */
export function chime() {
  tone(880, 0, 0.9, 0.1);
  tone(1318.5, 0.18, 1.2, 0.08);
}

/** Cork popping. */
export function pop() {
  const c = ready();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  const t = c.currentTime;
  o.frequency.setValueAtTime(520, t);
  o.frequency.exponentialRampToValueAtTime(140, t + 0.09);
  g.gain.setValueAtTime(0.18, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(out!);
  o.start(t);
  o.stop(t + 0.15);
  burst(0, 0.05, 0.08, 'highpass', 2500);
}

/** Soft thud when the tomato lands. */
export function plop() {
  tone(150, 0, 0.18, 0.12, 'triangle');
  burst(0, 0.08, 0.06, 'lowpass', 600);
}

// ---------- jar knocks ----------

/** Below this impact speed (m/s, scene units) nothing is heard. */
const QUIET = 0.4;
const PER_SECOND = 16;
const MIN_GAP = 0.022;
let stamps: number[] = [];

/** Rate limit: at most PER_SECOND knocks a second, never two within MIN_GAP. */
function allow(c: AudioContext) {
  const t = c.currentTime;
  stamps = stamps.filter((s) => t - s < 1);
  if (stamps.length >= PER_SECOND || (stamps.length && t - stamps[stamps.length - 1] < MIN_GAP)) return false;
  stamps.push(t);
  return true;
}

/**
 * A tomato hitting the glass (a muted clink) or another tomato (a soft thump). Louder and a little brighter
 * the harder the hit; `size` (tomato radius) lowers the pitch for big fruit.
 */
export function knock(kind: 'glass' | 'fruit', speed: number, size = 0.25) {
  const c = ready();
  if (!c || speed < QUIET || !allow(c)) return;
  const v = Math.min(1, (speed - QUIET) / 3.5);
  const gain = 0.02 + v * 0.16;
  const low = 0.25 / Math.max(0.12, size);
  if (kind === 'glass') {
    const f = (1650 + Math.random() * 450) * (0.92 + v * 0.16);
    tone(f, 0, 0.09 + v * 0.14, gain * 0.55);
    tone(f * 2.37, 0, 0.06 + v * 0.08, gain * 0.25);
    tone(f * 3.91, 0, 0.04, gain * 0.12);
    burst(0, 0.03, gain * 0.5, 'bandpass', 3200, 1.5);
    tone(170 * low, 0, 0.07, gain * 0.5, 'triangle');
  } else {
    tone((120 + Math.random() * 30) * low, 0, 0.08 + v * 0.05, gain * 0.7, 'triangle');
    burst(0, 0.06, gain * 0.7, 'lowpass', 420 + v * 400, 0.7);
  }
}
