import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getApp } from '../registry';
import type { AppArgs } from '../types';
import { persistStorage } from './storage';

export interface WinState {
  id: string;
  appId: string;
  args: AppArgs;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  fullscreen: boolean;
}

interface WindowsState {
  windows: WinState[];
  zTop: number;
  /** Most recently used app ids, newest first (for the dock's recents). */
  recent: string[];
  open: (appId: string, args?: AppArgs) => string | undefined;
  close: (id: string) => void;
  focus: (id: string) => void;
  minimize: (id: string) => void;
  toggleFullscreen: (id: string) => void;
  setBounds: (id: string, b: Partial<Pick<WinState, 'x' | 'y' | 'w' | 'h'>>) => void;
  setArgs: (id: string, args: AppArgs) => void;
  minimizeAll: () => void;
}

export const STATUS_H = 34;
const DOCK_RESERVE = 110;

let seq = 0;
const newId = (appId: string) => `${appId}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

function initialBounds(appId: string, count: number) {
  const app = getApp(appId)!;
  const vw = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const vh = typeof window === 'undefined' ? 900 : window.innerHeight;
  const w = Math.min(app.defaultSize.w, vw - 32);
  const h = Math.min(app.defaultSize.h, vh - STATUS_H - DOCK_RESERVE);
  const offset = (count % 6) * 28;
  // Lean right so the home screen's widgets stay visible on wide screens.
  const lean = vw >= 1200 ? Math.min(160, vw - w - 40 - Math.round((vw - w) / 2)) : 0;
  const x = Math.max(16, Math.round((vw - w) / 2) + lean + offset - 40);
  const y = Math.max(STATUS_H + 12, Math.round((vh - DOCK_RESERVE - h) / 2) + offset - 20);
  return { x, y, w, h };
}

export const useWindows = create<WindowsState>()(
  persist(
    (set, get) => ({
      windows: [],
      zTop: 1,
      recent: [],
      open: (appId, args = {}) => {
        const app = getApp(appId);
        if (!app) return undefined;
        const { windows, zTop } = get();
        const z = zTop + 1;
        const recent = [appId, ...get().recent.filter((r) => r !== appId)].slice(0, 8);
        if (!app.multiInstance) {
          const existing = windows.find((w) => w.appId === appId);
          if (existing) {
            const nextArgs = Object.keys(args).length ? args : existing.args;
            set({
              zTop: z,
              recent,
              windows: windows.map((w) => (w.id === existing.id ? { ...w, z, minimized: false, args: nextArgs } : w)),
            });
            return existing.id;
          }
        }
        const id = newId(appId);
        const win: WinState = { id, appId, args, z, minimized: false, fullscreen: false, ...initialBounds(appId, windows.length) };
        set({ zTop: z, recent, windows: [...windows, win] });
        return id;
      },
      close: (id) => set({ windows: get().windows.filter((w) => w.id !== id) }),
      focus: (id) => {
        const { windows, zTop } = get();
        const target = windows.find((w) => w.id === id);
        if (!target || (target.z === zTop && !target.minimized)) return;
        set({ zTop: zTop + 1, windows: windows.map((w) => (w.id === id ? { ...w, z: zTop + 1, minimized: false } : w)) });
      },
      minimize: (id) => set({ windows: get().windows.map((w) => (w.id === id ? { ...w, minimized: true } : w)) }),
      minimizeAll: () => set({ windows: get().windows.map((w) => ({ ...w, minimized: true })) }),
      toggleFullscreen: (id) =>
        set({ windows: get().windows.map((w) => (w.id === id ? { ...w, fullscreen: !w.fullscreen } : w)) }),
      setBounds: (id, b) => set({ windows: get().windows.map((w) => (w.id === id ? { ...w, ...b } : w)) }),
      setArgs: (id, args) => set({ windows: get().windows.map((w) => (w.id === id ? { ...w, args } : w)) }),
    }),
    {
      name: 'alexos.windows',
      storage: persistStorage,
      // Drop windows of apps that no longer exist.
      merge: (persisted, current) => {
        const p = persisted as Partial<WindowsState> | undefined;
        return {
          ...current,
          ...p,
          windows: (p?.windows ?? []).filter((w) => getApp(w.appId)),
        };
      },
      partialize: (s) => ({ windows: s.windows, zTop: s.zTop, recent: s.recent }),
    },
  ),
);

/** The visible window with the highest z, if any. */
export function topWindow(windows: WinState[]): WinState | undefined {
  return windows.filter((w) => !w.minimized).sort((a, b) => b.z - a.z)[0];
}
