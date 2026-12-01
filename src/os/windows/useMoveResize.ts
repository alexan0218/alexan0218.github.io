import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { capturePointer, movedPast } from '../gestures';
import { STATUS_H, useWindows, type WinState } from '../store/windows';
import type { AppManifest } from '../types';

export type DragEdge = 'move' | 'e' | 's' | 'se';
type Bounds = { x: number; y: number; w: number; h: number };

const DOUBLE_TAP_MS = 320;

/**
 * Move a window by its top bar and resize it by its edges. Double-tap (or double-click) the top bar to maximize,
 * again to restore; dragging or resizing a maximized window restores it first. `live` is true while the pointer
 * is moving the window, so its position follows instantly instead of animating.
 */
export function useMoveResize(win: WinState, app: AppManifest, bounds: Bounds, enabled: boolean) {
  const { focus, toggleMaximize, restoreTo, setBounds } = useWindows.getState();
  const drag = useRef<{ edge: DragEdge; x: number; y: number; start: Bounds; moved: boolean } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const [live, setLive] = useState(false);

  const down = (edge: DragEdge) => (e: RPointerEvent) => {
    if (!enabled || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    focus(win.id);
    capturePointer(e);
    drag.current = { edge, x: e.clientX, y: e.clientY, start: { ...bounds }, moved: false };
  };

  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved) {
      if (!movedPast(d, e, 5)) return;
      d.moved = true;
      setLive(true);
      if (win.maximized) {
        if (d.edge === 'move') {
          // Restore the normal size under the pointer, keeping the grab point.
          const ratio = (d.x - d.start.x) / d.start.w;
          d.start = { x: Math.round(d.x - ratio * win.w), y: STATUS_H + 6, w: win.w, h: win.h };
        }
        restoreTo(win.id, d.start);
      }
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const { x, y, w, h } = d.start;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (d.edge === 'move') {
      setBounds(win.id, {
        x: Math.round(Math.min(vw - 80, Math.max(80 - w, x + dx))),
        y: Math.round(Math.min(vh - 60, Math.max(STATUS_H, y + dy))),
      });
    } else {
      setBounds(win.id, {
        w: Math.round(d.edge === 's' ? w : Math.max(app.minSize.w, Math.min(vw - x, w + dx))),
        h: Math.round(d.edge === 'e' ? h : Math.max(app.minSize.h, Math.min(vh - y, h + dy))),
      });
    }
  };

  const up = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setLive(false);
    if (!d || d.edge !== 'move' || d.moved) return;
    const now = performance.now();
    const prev = lastTap.current;
    if (prev && now - prev.t < DOUBLE_TAP_MS && !movedPast(prev, e, 24)) {
      lastTap.current = null;
      toggleMaximize(win.id);
    } else lastTap.current = { t: now, x: e.clientX, y: e.clientY };
  };

  /** Pointer handlers for the top bar ('move') or one of the resize edges. */
  const handlers = (edge: DragEdge) => ({ onPointerDown: down(edge), onPointerMove: move, onPointerUp: up, onPointerCancel: up });
  return { live, handlers };
}
