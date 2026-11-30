import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { persistStorage } from '@/os/store/storage';
import { BLOSSOM_MS, dayKey, DURATION_MAX, DURATION_MIN, growth, MIN, type Session } from './model';

/**
 * Clock for the timer. `?clock=60x` speeds time up (for demos and tests): a 25-minute session then
 * takes 25 seconds.
 */
const speed = (() => {
  try {
    const m = /^(\d+(?:\.\d+)?)x$/.exec(new URLSearchParams(location.search).get('clock') ?? '');
    return m ? Number(m[1]) : 1;
  } catch {
    return 1;
  }
})();
const origin = Date.now();
export const now = () => (speed === 1 ? Date.now() : origin + (Date.now() - origin) * speed);

export type Status = 'idle' | 'running' | 'paused';

interface FocusState {
  status: Status;
  setMin: number;
  sessionStart: number;
  /** Start of the current running stretch. */
  startedAt: number;
  /** Focus time banked before the current stretch (pauses excluded). */
  banked: number;
  seed: number;
  /** A finished session whose tomato still has to drop into the jar. */
  pendingHarvest: string | null;
  notice: string | null;
  setDuration: (min: number) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  /** Stop (or complete) the session. Returns the harvested session, or null if it was under 5 minutes. */
  stop: (completed?: boolean) => Session | null;
  clearHarvest: () => void;
  dismissNotice: () => void;
}

export const focusMsOf = (s: Pick<FocusState, 'status' | 'banked' | 'startedAt'>, t = now()) =>
  s.banked + (s.status === 'running' ? Math.max(0, t - s.startedAt) : 0);

export const useFocus = create<FocusState>()(
  persist(
    (set, get) => ({
      status: 'idle',
      setMin: 25,
      sessionStart: 0,
      startedAt: 0,
      banked: 0,
      seed: 1,
      pendingHarvest: null,
      notice: null,
      setDuration: (min) => {
        if (get().status !== 'idle') return;
        set({ setMin: Math.round(Math.min(DURATION_MAX, Math.max(DURATION_MIN, min))) });
      },
      start: () => {
        const t = now();
        set({ status: 'running', sessionStart: t, startedAt: t, banked: 0, seed: (Math.random() * 2 ** 31) | 0, notice: null });
      },
      pause: () => {
        const s = get();
        if (s.status !== 'running') return;
        set({ status: 'paused', banked: focusMsOf(s) });
      },
      resume: () => {
        if (get().status !== 'paused') return;
        set({ status: 'running', startedAt: now() });
      },
      stop: (completed = false) => {
        const s = get();
        if (s.status === 'idle') return null;
        const setMs = s.setMin * MIN;
        const focusMs = Math.min(setMs, focusMsOf(s));
        if (focusMs < BLOSSOM_MS) {
          set({ status: 'idle', banked: 0, notice: 'Focus for at least 5 minutes to grow a tomato.' });
          return null;
        }
        const g = growth(focusMs, setMs);
        const session: Session = {
          id: `s${s.sessionStart.toString(36)}`,
          start: s.sessionStart,
          end: now(),
          focusMs,
          setMs,
          seed: s.seed,
          radius: g.radius,
          ripeness: g.ripeness,
          completed,
        };
        useJars.getState().add(session);
        set({ status: 'idle', banked: 0, pendingHarvest: session.id, notice: null });
        return session;
      },
      clearHarvest: () => set({ pendingHarvest: null }),
      dismissNotice: () => set({ notice: null }),
    }),
    {
      name: 'alexos.tomato.focus',
      storage: persistStorage,
      partialize: (s) => ({ status: s.status, setMin: s.setMin, sessionStart: s.sessionStart, startedAt: s.startedAt, banked: s.banked, seed: s.seed, pendingHarvest: s.pendingHarvest }),
    },
  ),
);

// ---------- jars: one per local day, stored in IndexedDB ----------

const KEY = 'alexos.tomato.days';

interface JarsState {
  loaded: boolean;
  days: Record<string, Session[]>;
  load: () => Promise<void>;
  add: (s: Session) => void;
  clearAll: () => Promise<void>;
}

export const useJars = create<JarsState>()((set, get) => ({
  loaded: false,
  days: {},
  load: async () => {
    if (get().loaded) return;
    let days: Record<string, Session[]> = {};
    try {
      days = ((await idbGet(KEY)) as Record<string, Session[]> | undefined) ?? {};
    } catch {
      /* storage unavailable */
    }
    // Merge anything added before the load finished.
    const pending = get().days;
    for (const [k, list] of Object.entries(pending)) days[k] = [...(days[k] ?? []).filter((x) => !list.some((y) => y.id === x.id)), ...list];
    set({ loaded: true, days });
  },
  add: (s) => {
    const k = dayKey(s.end);
    const days = { ...get().days, [k]: [...(get().days[k] ?? []).filter((x) => x.id !== s.id), s] };
    set({ days });
    if (get().loaded) void idbSet(KEY, days).catch(() => undefined);
    else void get().load().then(() => idbSet(KEY, get().days).catch(() => undefined));
  },
  clearAll: async () => {
    set({ days: {} });
    try {
      await idbSet(KEY, {});
    } catch {
      /* ignore */
    }
  },
}));
