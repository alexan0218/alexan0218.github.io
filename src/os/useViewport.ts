import { useSyncExternalStore } from 'react';
import type { FormFactor } from './layout/model';

export interface Viewport {
  w: number;
  h: number;
  ff: FormFactor;
}

function formFactor(w: number, h: number): FormFactor {
  if (Math.min(w, h) < 600) return 'phone';
  if (w < 1200) return 'tablet';
  return 'desktop';
}

let snapshot: Viewport = read();
function read(): Viewport {
  const w = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const h = typeof window === 'undefined' ? 900 : window.innerHeight;
  return { w, h, ff: formFactor(w, h) };
}

function subscribe(cb: () => void) {
  const on = () => {
    const next = read();
    if (next.w !== snapshot.w || next.h !== snapshot.h) {
      snapshot = next;
      cb();
    }
  };
  window.addEventListener('resize', on);
  return () => window.removeEventListener('resize', on);
}

export function useViewport(): Viewport {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}

export interface GridMetrics {
  cols: number;
  rows: number;
  tile: number;
  /** Actual column width: the grid spans the screen between `pad` on each side. */
  colW: number;
  rowH: number;
  pad: number;
}

/** The home screen grid fills the whole screen, so icons can go anywhere on it, right side included. */
export function gridMetrics({ w, h, ff }: Viewport): GridMetrics {
  const base =
    ff === 'phone'
      ? { minCol: 0, cols: 4, tile: 62, rowH: 98, top: 58, bottom: 128, pad: 20 }
      : ff === 'tablet'
        ? { minCol: 108, cols: 6, tile: 72, rowH: 120, top: 64, bottom: 132, pad: 40 }
        : { minCol: 112, cols: 8, tile: 76, rowH: 126, top: 70, bottom: 136, pad: 56 };
  const inner = w - base.pad * 2;
  // Phones keep 4 columns; wider screens get as many columns of at least `minCol` px as fit.
  const cols = base.minCol ? Math.max(base.cols, Math.floor(inner / base.minCol)) : base.cols;
  const rows = Math.max(3, Math.floor((h - base.top - base.bottom) / base.rowH));
  return { cols, rows, tile: base.tile, colW: inner / cols, rowH: base.rowH, pad: base.pad };
}
