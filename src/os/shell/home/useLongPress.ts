import { useRef, type PointerEvent as RPointerEvent } from 'react';
import { movedPast } from '../../gestures';
import { useSystem } from '../../store/system';

const LONG_PRESS_MS = 550;

/**
 * Long-press on an app icon or widget (mouse or touch) enters jiggle mode, like iPadOS. Empty space never does.
 * `suppressClick` is set briefly after the press fires so letting go doesn't also open the app.
 */
export function useLongPress() {
  const press = useRef<{ x: number; y: number; t: ReturnType<typeof setTimeout> } | null>(null);
  const suppressClick = useRef(false);

  const cancel = () => {
    if (press.current) clearTimeout(press.current.t);
    press.current = null;
  };

  const onPointerDown = (e: RPointerEvent) => {
    if (useSystem.getState().editing || e.button !== 0) return;
    if (!(e.target as HTMLElement).closest('[data-item], [data-recent]')) return;
    cancel();
    press.current = {
      x: e.clientX,
      y: e.clientY,
      t: setTimeout(() => {
        press.current = null;
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 400);
        useSystem.getState().set({ editing: true });
        if ('vibrate' in navigator) navigator.vibrate?.(12);
      }, LONG_PRESS_MS),
    };
  };

  const onPointerMove = (e: RPointerEvent) => {
    if (press.current && movedPast(press.current, e, 8)) cancel();
  };

  return {
    cancel,
    suppressClick,
    handlers: { onPointerDown, onPointerMove, onPointerUp: cancel, onPointerCancel: cancel, onPointerLeave: cancel },
  };
}
