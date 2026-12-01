import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import { persistStorage } from '@/os/store/storage';
import { clampDuration, dayKey, DURATION_DEFAULT, growth, LOG_MIN_MS, MIN, type EndReason, type Session } from './model';

const query = typeof location === 'undefined' ? '' : location.search;
/** `?clock=60x` starts with a fast clock; it and `?debug=1` open the debug controls. */
const urlSpeed = Number(/[?&]clock=(\d+(?:\.\d+)?)x/.exec(query)?.[1] ?? 1) || 1;
const urlDebug = /[?&]debug=1/.test(query) || urlSpeed !== 1;

/** How long the app may go without a heartbeat before a running session counts as closed. */
export const STALE_MS = 10_000;

export type Status = 'idle' | 'running' | 'paused';

interface FocusState {
  status: Status;
  /** Session length, ms (whole seconds). */
  setMs: number;
  sessionStart: number;
  /** Start of the current running stretch. */
  startedAt: number;
  /** Focus time banked before the current stretch (pauses excluded). */
  banked: number;
  /** Last heartbeat from the app while it was in front. */
  lastSeen: number;
  seed: number;
  /** Debug: how fast focus time passes (1 = real time). Not persisted. */
  speed: number;
  debug: boolean;
  /** A finished session whose tomato still has to drop into the jar. */
  pendingHarvest: string | null;
  notice: string | null;
  setDuration: (ms: number) => void;
  start: () => void;
  pause: () => void;
  resume: () => void;
  /**
   * End the session at `at` (default now) and log it. Returns the session, or null if it was under a minute.
   * A session stopped during the blossom is logged but grows no tomato.
   */
  stop: (reason: EndReason, at?: number) => Session | null;
  beat: () => void;
  setDebug: (on: boolean) => void;
  setSpeed: (x: number) => void;
  /** Debug: add focus time to the running session. */
  skip: (ms: number) => void;
  clearHarvest: () => void;
  dismissNotice: () => void;
}

export const focusMsOf = (s: Pick<FocusState, 'status' | 'banked' | 'startedAt' | 'speed'>, t = Date.now()) =>
  s.banked + (s.status === 'running' ? Math.max(0, t - s.startedAt) * s.speed : 0);

const ENDED: Record<EndReason, string | null> = {
  done: null,
  stopped: null,
  background: 'Tomato went to the background, so the session ended.',
  closed: 'Tomato was closed, so the session ended.',
};

export const useFocus = create<FocusState>()(
  persist(
    (set, get) => ({
      status: 'idle',
      setMs: DURATION_DEFAULT,
      sessionStart: 0,
      startedAt: 0,
      banked: 0,
      lastSeen: 0,
      seed: 1,
      speed: urlSpeed,
      debug: urlDebug,
      pendingHarvest: null,
      notice: null,
      setDuration: (ms) => {
        if (get().status !== 'idle') return;
        set({ setMs: clampDuration(ms) });
      },
      start: () => {
        const t = Date.now();
        set({ status: 'running', sessionStart: t, startedAt: t, lastSeen: t, banked: 0, seed: (Math.random() * 2 ** 31) | 0, notice: null });
      },
      pause: () => {
        const s = get();
        if (s.status !== 'running') return;
        set({ status: 'paused', banked: focusMsOf(s) });
      },
      resume: () => {
        if (get().status !== 'paused') return;
        set({ status: 'running', startedAt: Date.now() });
      },
      stop: (reason, at = Date.now()) => {
        const s = get();
        if (s.status === 'idle') return null;
        const focusMs = Math.min(s.setMs, focusMsOf(s, at));
        const ended = ENDED[reason];
        if (focusMs < LOG_MIN_MS) {
          set({ status: 'idle', banked: 0, notice: [ended, 'Under a minute, so nothing was logged.'].filter(Boolean).join(' ') });
          return null;
        }
        const g = growth(focusMs, s.setMs);
        const fruit = g.stage !== 'blossom';
        const session: Session = {
          id: `s${s.sessionStart.toString(36)}`,
          start: s.sessionStart,
          end: Math.max(s.sessionStart, at),
          focusMs,
          setMs: s.setMs,
          seed: s.seed,
          radius: fruit ? g.radius : 0,
          ripeness: g.ripeness,
          completed: reason === 'done',
          reason,
        };
        useJars.getState().add(session);
        set({
          status: 'idle',
          banked: 0,
          pendingHarvest: fruit ? session.id : null,
          notice: [ended, fruit ? null : 'It ended during the blossom, so no tomato grew.'].filter(Boolean).join(' ') || null,
        });
        return session;
      },
      beat: () => set({ lastSeen: Date.now() }),
      setDebug: (on) => set(on ? { debug: true } : { debug: false, speed: 1, ...bank(get()) }),
      setSpeed: (x) => set({ speed: x, ...bank(get()) }),
      skip: (ms) => {
        const s = get();
        if (s.status === 'idle') return;
        set({ ...bank(s), banked: Math.min(s.setMs, focusMsOf(s) + ms) });
      },
      clearHarvest: () => set({ pendingHarvest: null }),
      dismissNotice: () => set({ notice: null }),
    }),
    {
      name: 'alexos.tomato.focus',
      version: 2,
      storage: persistStorage,
      partialize: (s) => ({
        status: s.status,
        setMs: s.setMs,
        sessionStart: s.sessionStart,
        startedAt: s.startedAt,
        banked: s.banked,
        lastSeen: s.lastSeen,
        seed: s.seed,
        pendingHarvest: s.pendingHarvest,
      }),
      migrate: (old, version) => {
        const o = (old ?? {}) as Record<string, unknown>;
        if (version < 2) {
          o.setMs = clampDuration(((o.setMin as number) ?? 25) * MIN);
          delete o.setMin;
          o.lastSeen = Date.now();
        }
        return o as unknown as FocusState;
      },
    },
  ),
);

/** Bank the running stretch so the clock speed can change without rewriting the past. */
function bank(s: FocusState) {
  return s.status === 'running' ? { banked: focusMsOf(s), startedAt: Date.now() } : {};
}

/**
 * A session left running when the page was closed ends where the app was last seen. Runs when the store loads,
 * before the app can mount and start a fresh heartbeat.
 */
export function recoverStale(t = Date.now()): Session | null {
  const s = useFocus.getState();
  if (s.status === 'idle' || t - s.lastSeen <= STALE_MS) return null;
  return s.stop('closed', Math.max(s.lastSeen, s.sessionStart));
}

// ---------- jars: one per local day, stored in IndexedDB ----------

const KEY = 'alexos.tomato.days';

interface JarsState {
  loaded: boolean;
  days: Record<string, Session[]>;
  load: () => Promise<void>;
  add: (s: Session) => void;
  /** Delete a logged session; its tomato leaves that day's jar. Returns it, for undo. */
  remove: (id: string) => Session | null;
  clearAll: () => Promise<void>;
}

export const useJars = create<JarsState>()((set, get) => {
  const save = () => {
    if (get().loaded) void idbSet(KEY, get().days).catch(() => undefined);
    else void get().load().then(() => idbSet(KEY, get().days).catch(() => undefined));
  };
  return {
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
      set({ days: { ...get().days, [k]: [...(get().days[k] ?? []).filter((x) => x.id !== s.id), s].sort((a, b) => a.end - b.end) } });
      save();
    },
    remove: (id) => {
      for (const [k, list] of Object.entries(get().days)) {
        const hit = list.find((s) => s.id === id);
        if (!hit) continue;
        const days = { ...get().days, [k]: list.filter((s) => s.id !== id) };
        if (!days[k].length) delete days[k];
        set({ days });
        save();
        return hit;
      }
      return null;
    },
    clearAll: async () => {
      set({ days: {} });
      try {
        await idbSet(KEY, {});
      } catch {
        /* ignore */
      }
    },
  };
});

recoverStale();
