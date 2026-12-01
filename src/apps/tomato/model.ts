/** Pure model for the Tomato focus timer: durations, growth stages, sizes, colors, days. */

export const SEC = 1000;
export const MIN = 60_000;
/** Session length limits, and the default. Durations are set in whole seconds. */
export const DURATION_MIN = 5 * MIN;
export const DURATION_MAX = 90 * MIN;
export const DURATION_DEFAULT = 25 * MIN;
/** The first part of every session is the blossom; the fruit sets once it's over. */
export const BLOSSOM_SHARE = 0.2;
/** Focus shorter than this isn't worth a log entry. */
export const LOG_MIN_MS = MIN;

export type Stage = 'blossom' | 'green' | 'turning' | 'ripe';

/** Why a session ended. */
export type EndReason = 'done' | 'stopped' | 'background' | 'closed';

export interface Session {
  id: string;
  /** Session start / end, ms epoch. */
  start: number;
  end: number;
  focusMs: number;
  setMs: number;
  seed: number;
  /** Final tomato radius (scene units) and ripeness 0..1 at harvest. Radius 0: stopped during the blossom, no fruit. */
  radius: number;
  ripeness: number;
  completed: boolean;
  reason?: EndReason;
}

export const hasFruit = (s: Pick<Session, 'radius'>) => s.radius > 0;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Clamp a duration to the allowed range, in whole seconds. */
export function clampDuration(ms: number): number {
  return Math.round(clamp(ms, DURATION_MIN, DURATION_MAX) / 1000) * 1000;
}

/** Full-grown radius for a session of this length: cherry for short, beefsteak for long. */
export function fullRadius(setMs: number): number {
  const minutes = clamp(setMs, DURATION_MIN, DURATION_MAX) / MIN;
  return 0.0855 * Math.cbrt(minutes);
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

/**
 * How the tomato looks after `focusMs` of focus in a session set to `setMs`. The stages scale with the
 * session, so a 5-minute session ends with a ripe tomato just like a 90-minute one (only smaller).
 */
export function growth(focusMs: number, setMs: number): Growth {
  const progress = clamp(focusMs / setMs);
  if (progress < BLOSSOM_SHARE) return { stage: 'blossom', bloom: progress / BLOSSOM_SHARE, progress, ripeness: 0, radius: 0 };
  // The fruit grows from a small green bead (30%) to full size by the set time.
  const fruitT = (progress - BLOSSOM_SHARE) / (1 - BLOSSOM_SHARE);
  const radius = fullRadius(setMs) * (0.3 + 0.7 * smooth(fruitT));
  // Color: green until 45%, turning to orange by 80%, then to red at 100%.
  const ripeness = progress >= 1 ? 1 : progress < 0.45 ? 0 : progress < 0.8 ? ((progress - 0.45) / 0.35) * 0.6 : 0.6 + ((progress - 0.8) / 0.2) * 0.4;
  const stage: Stage = progress >= 1 ? 'ripe' : progress < 0.45 ? 'green' : 'turning';
  return { stage, bloom: 1, progress, ripeness: clamp(ripeness), radius };
}

export const STAGE_LABEL: Record<Stage, string> = {
  blossom: 'Blossom',
  green: 'Fruit',
  turning: 'Ripening',
  ripe: 'Ripe',
};

type RGB = [number, number, number];
/** Skin colors (sRGB 0..1), matched to the reference renders: green, breaker, orange, red. */
const STOPS: [number, RGB][] = [
  [0, [0.42, 0.6, 0.2]],
  [0.25, [0.68, 0.68, 0.2]],
  [0.5, [0.9, 0.52, 0.14]],
  [0.75, [0.88, 0.36, 0.12]],
  [1, [0.82, 0.2, 0.09]],
];

/** Skin color (sRGB 0..1) for a ripeness value. */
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

export const cssColor = ([r, g, b]: RGB) => `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;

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

/** "25 min", "1 h 15 min", "4 min 30 s", "40 s". */
export function fmtDuration(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60 && s % 60) return `${m} min ${s % 60} s`;
  const mr = Math.round(s / 60);
  if (mr < 60) return `${mr} min`;
  const h = Math.floor(mr / 60);
  return mr % 60 ? `${h} h ${mr % 60} min` : `${h} h`;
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
