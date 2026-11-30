/** Pure model for the Tomato focus timer: growth stages, sizes, colors, days. */

export const MIN = 60_000;
export const BLOSSOM_MS = 5 * MIN;
export const DURATION_MIN = 10;
export const DURATION_MAX = 90;
export const PRESETS = [15, 25, 45, 60];

export type Stage = 'blossom' | 'green' | 'turning' | 'ripe';

export interface Session {
  id: string;
  /** Session start / end, ms epoch. */
  start: number;
  end: number;
  focusMs: number;
  setMs: number;
  seed: number;
  /** Final tomato radius (scene units) and ripeness 0..1 at harvest. */
  radius: number;
  ripeness: number;
  completed: boolean;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Full-grown radius for a session of this length: cherry for short, beefsteak for long. */
export function fullRadius(setMs: number): number {
  const minutes = clamp(setMs / MIN, DURATION_MIN, DURATION_MAX);
  return 0.056 * Math.cbrt(minutes);
}

export interface Growth {
  stage: Stage;
  /** 0..1 how open the blossom is (blossom stage only). */
  bloom: number;
  /** 0..1 overall progress toward the set time. */
  progress: number;
  /** Ripeness 0 (green) .. 1 (red). */
  ripeness: number;
  /** Current radius in scene units. */
  radius: number;
}

/** How the tomato looks after `focusMs` of focus in a session set to `setMs`. */
export function growth(focusMs: number, setMs: number): Growth {
  const progress = clamp(focusMs / setMs);
  if (focusMs < BLOSSOM_MS) {
    return { stage: 'blossom', bloom: clamp(focusMs / BLOSSOM_MS), progress, ripeness: 0, radius: 0 };
  }
  // Fruit grows from a small green bead (35%) to full size by the set time.
  const fruitT = clamp((focusMs - BLOSSOM_MS) / Math.max(1, setMs - BLOSSOM_MS));
  const radius = fullRadius(setMs) * (0.35 + 0.65 * smooth(fruitT));
  // Color: green until 40%, turning until 75%, then to red at 100%.
  const ripeness = progress < 0.4 ? 0 : progress < 0.75 ? ((progress - 0.4) / 0.35) * 0.55 : 0.55 + ((progress - 0.75) / 0.25) * 0.45;
  const stage: Stage = progress >= 1 ? 'ripe' : progress < 0.4 ? 'green' : 'turning';
  return { stage, bloom: 1, progress, ripeness: clamp(ripeness), radius };
}

export const STAGE_LABEL: Record<Stage, string> = {
  blossom: 'Blossom',
  green: 'Green tomato',
  turning: 'Turning',
  ripe: 'Ripe',
};

type RGB = [number, number, number];
const STOPS: [number, RGB][] = [
  [0, [0.35, 0.62, 0.2]],
  [0.3, [0.62, 0.72, 0.22]],
  [0.55, [0.95, 0.62, 0.16]],
  [0.8, [0.93, 0.3, 0.12]],
  [1, [0.84, 0.12, 0.08]],
];

/** Skin color (linear-ish RGB 0..1) for a ripeness value. */
export function skinColor(ripeness: number): RGB {
  const r = clamp(ripeness);
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i];
    const [t0, c0] = STOPS[i - 1];
    if (r <= t1) {
      const t = (r - t0) / (t1 - t0);
      return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

/** Local calendar day, e.g. "2026-11-30". A new day means a new jar. */
export function dayKey(t: number | Date): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fmtClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function fmtDuration(ms: number): string {
  const m = Math.round(ms / MIN);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** Monday-based start of the week for a day key. */
export function weekStart(key: string): string {
  const [y, mo, d] = key.split('-').map(Number);
  const date = new Date(y, mo - 1, d);
  const dow = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - dow);
  return dayKey(date);
}

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
