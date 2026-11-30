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
  colW: number;
  rowH: number;
  capacity: number;
}

export function gridMetrics({ w, h, ff }: Viewport): GridMetrics {
  const base =
    ff === 'phone'
      ? { cols: 4, tile: 62, colW: Math.floor((Math.min(w, 520) - 40) / 4), rowH: 98, top: 58, bottom: 128 }
      : ff === 'tablet'
        ? { cols: 6, tile: 72, colW: 108, rowH: 120, top: 64, bottom: 132 }
        : { cols: 8, tile: 76, colW: 112, rowH: 126, top: 70, bottom: 136 };
  const rows = Math.max(3, Math.floor((h - base.top - base.bottom) / base.rowH));
  return { cols: base.cols, rows, tile: base.tile, colW: base.colW, rowH: base.rowH, capacity: base.cols * rows };
}
