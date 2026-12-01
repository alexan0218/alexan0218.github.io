/**
 * Modeled session memory. Browsers don't report reliable per-tab memory (Safari and iPhone report none),
 * so each app declares a size in its manifest and the OS adds them up against a fixed budget, like a
 * device with a set amount of RAM. Pure functions so they can be unit tested.
 */
import type { WinState } from './store/windows';

export const BUDGET_MB = 1024;
/** The OS itself: shell, wallpaper, widgets. */
export const SYSTEM_MB = 140;
/** Above this share of the budget, background apps are closed, least recently used first. */
export const LIMIT = 0.8;
const DEFAULT_APP_MB = 60;

export interface Usage {
  used: number;
  total: number;
  ratio: number;
  /** One entry per open window, largest first. */
  apps: { windowId: string; appId: string; mb: number }[];
}

export function usage(windows: WinState[], memOf: (appId: string) => number | undefined): Usage {
  const apps = windows
    .map((w) => ({ windowId: w.id, appId: w.appId, mb: memOf(w.appId) ?? DEFAULT_APP_MB }))
    .sort((a, b) => b.mb - a.mb);
  const used = SYSTEM_MB + apps.reduce((n, a) => n + a.mb, 0);
  return { used, total: BUDGET_MB, ratio: used / BUDGET_MB, apps };
}

/**
 * Windows to close so usage drops to the limit: background windows only (never the ones on screen),
 * least recently used (lowest z) first.
 */
export function toEvict(windows: WinState[], visible: Set<string>, memOf: (appId: string) => number | undefined): WinState[] {
  let used = usage(windows, memOf).used;
  const out: WinState[] = [];
  for (const w of windows.filter((x) => !visible.has(x.id)).sort((a, b) => a.z - b.z)) {
    if (used <= BUDGET_MB * LIMIT) break;
    out.push(w);
    used -= memOf(w.appId) ?? DEFAULT_APP_MB;
  }
  return out;
}

/** Ids of the windows on screen: the front one on phones, every non-background one elsewhere. */
export function visibleIds(windows: WinState[], phone: boolean): Set<string> {
  const shown = windows.filter((w) => !w.minimized);
  if (!phone) return new Set(shown.map((w) => w.id));
  const top = shown.sort((a, b) => b.z - a.z)[0];
  return new Set(top ? [top.id] : []);
}
