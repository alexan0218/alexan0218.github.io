import { useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { capturePointer, Trail } from '../gestures';
import { useUi } from '../store/ui';
import { useWindows, type WinState } from '../store/windows';

/** Drag the bar up at least this far (or flick it) to send the app to the background. */
const BACKGROUND_PX = 90;
/** Touch only: drag up at least this far and hold still this long to open the app switcher. */
const SWITCHER_PX = 70;
const HOLD_MS = 380;

/**
 * The invisible bar at a window's bottom edge. Drag it up to send the app to the background. On touch, dragging
 * up and holding still opens the app switcher; with a mouse it never does, since that surprised desktop users.
 * `pull` is how far it is dragged up, for the window's shrink-as-you-pull feedback.
 */
export function useBottomBar(win: WinState, enabled: boolean) {
  const [pull, setPull] = useState(0);
  const grab = useRef<{ y: number; mouse: boolean; trail: Trail; hold: ReturnType<typeof setTimeout> | null; switched: boolean } | null>(null);

  // Restart the "hold still" timer: it fires only when the pointer stops moving far enough up.
  const armHold = (dy: number) => {
    const g = grab.current;
    if (!g || g.mouse) return;
    if (g.hold) clearTimeout(g.hold);
    g.hold =
      dy >= SWITCHER_PX
        ? setTimeout(() => {
            if (!grab.current) return;
            grab.current.switched = true;
            // The window keeps its pulled position and glides from there into its card.
            useUi.getState().setSwitcher(true);
            setPull(0);
          }, HOLD_MS)
        : null;
  };

  const down = (e: RPointerEvent) => {
    if (!enabled || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    capturePointer(e);
    grab.current = { y: e.clientY, mouse: e.pointerType === 'mouse', trail: new Trail(e.clientY), hold: null, switched: false };
  };

  const move = (e: RPointerEvent) => {
    const g = grab.current;
    if (!g || g.switched) return;
    const dy = Math.max(0, g.y - e.clientY);
    const still = Math.abs(e.clientY - g.trail.lastY) <= 2;
    g.trail.add(e.clientY);
    setPull(dy);
    if (!still) armHold(dy);
  };

  const up = (e: RPointerEvent) => {
    const g = grab.current;
    grab.current = null;
    if (!g) return;
    if (g.hold) clearTimeout(g.hold);
    setPull(0);
    if (g.switched) return;
    const dy = Math.max(0, g.y - e.clientY);
    if (dy >= BACKGROUND_PX || (dy > 30 && g.trail.upwardSpeed(e.clientY) > 0.5)) useWindows.getState().minimize(win.id);
  };

  return { pull, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } };
}
