import { useRef, type PointerEvent as RPointerEvent, type RefObject, type WheelEvent as RWheelEvent } from 'react';
import { capturePointer, movedPast, Trail } from '../gestures';
import { useUi } from '../store/ui';
import { useWindows, type WinState } from '../store/windows';

/** Flick a card up at least this far, or this fast (px/ms), to quit the app. */
const QUIT_PX = 110;
const QUIT_SPEED = 0.5;

/**
 * A window shown as an app-switcher card: tap to open it, flick it up to quit, drag sideways (or scroll) to see
 * more cards. The flick moves the card and its label straight in the DOM, with no React render per pointer move.
 */
export function useCardGestures(win: WinState, cardRef: RefObject<HTMLElement | null>, scrollRange?: [number, number]) {
  const drag = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; scroll0: number; trail: Trail } | null>(null);
  const clampScroll = (x: number) => (scrollRange ? Math.max(scrollRange[0], Math.min(scrollRange[1], x)) : 0);
  const scrollTo = (x: number) => useUi.getState().setScrollX(clampScroll(x));

  const setLift = (dy: number | null) => {
    const card = cardRef.current;
    const label = document.querySelector<HTMLElement>(`[data-label="${win.id}"]`);
    for (const node of [card, label]) node?.classList.toggle('lifting', dy !== null);
    card?.style.setProperty('--pull', String(dy === null ? 0 : -dy));
    if (label) label.style.translate = dy === null ? '' : `0 ${dy}px`;
  };

  const down = (e: RPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    capturePointer(e);
    drag.current = { x: e.clientX, y: e.clientY, axis: null, scroll0: useUi.getState().scrollX, trail: new Trail(e.clientY) };
  };

  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.axis) {
      if (!movedPast(d, e, 6)) return;
      d.axis = Math.abs(e.clientY - d.y) > Math.abs(e.clientX - d.x) ? 'y' : 'x';
    }
    d.trail.add(e.clientY);
    const dy = e.clientY - d.y;
    // Upward follows the pointer; downward resists.
    if (d.axis === 'y') setLift(Math.min(0, dy) + Math.max(0, dy) * 0.15);
    else scrollTo(d.scroll0 + e.clientX - d.x);
  };

  const up = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.axis) {
      useWindows.getState().focus(win.id);
      useUi.getState().setSwitcher(false);
    } else if (d.axis === 'y') {
      const dy = e.clientY - d.y;
      // Quit: the card keeps its lifted position and flies off from there. Otherwise it springs back.
      if (dy < -QUIT_PX || (dy < -30 && d.trail.upwardSpeed(e.clientY) > QUIT_SPEED)) useWindows.getState().close(win.id);
      else setLift(null);
    }
  };

  const cancel = () => {
    drag.current = null;
    setLift(null);
  };

  return {
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: cancel,
    onWheel: (e: RWheelEvent) => scrollTo(useUi.getState().scrollX - (e.deltaX || e.deltaY)),
  };
}
