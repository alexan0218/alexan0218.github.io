import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, type PointerEvent as RPointerEvent } from 'react';
import { getApp } from '../registry';
import { useSystem } from '../store/system';
import { useUi } from '../store/ui';
import { useWindows } from '../store/windows';
import { useFinePointer } from '../useFinePointer';
import { useViewport } from '../useViewport';
import { AppIcon } from './AppIcon';
import { cardLayout } from './switcherLayout';

/**
 * iOS-style app switcher. The cards are the live app windows themselves (see WindowLayer, card mode);
 * this draws the blurred backdrop, each app's icon and name above its card, and the hint.
 */
export function Switcher({ phone }: { phone: boolean }) {
  const open = useUi((s) => s.switcher);
  const setSwitcher = useUi((s) => s.setSwitcher);
  const scrollX = useUi((s) => s.scrollX);
  const setScrollX = useUi((s) => s.setScrollX);
  const windows = useWindows((s) => s.windows);
  const reduce = useSystem((s) => s.reduceMotion);
  const vp = useViewport();
  const { slots, range } = cardLayout(windows, vp.w, vp.h, phone, scrollX);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSwitcher(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setSwitcher]);

  // Nothing left to switch to: go home.
  useEffect(() => {
    if (open && !windows.length) {
      const t = setTimeout(() => setSwitcher(false), 450);
      return () => clearTimeout(t);
    }
  }, [open, windows.length, setSwitcher]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="switcher"
          className="switcher"
          role="dialog"
          aria-label="Open apps"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2 }}
          onClick={() => setSwitcher(false)}
          onWheel={(e) => setScrollX(Math.max(range[0], Math.min(range[1], scrollX - (e.deltaX || e.deltaY))))}
        >
          {windows.map((w) => {
            const s = slots[w.id];
            if (!s) return null;
            const app = getApp(w.appId);
            return (
              <div
                key={w.id}
                className="sw-label"
                data-label={w.id}
                style={{ left: s.left, top: s.top - 40, zIndex: 9000 + s.index }}
              >
                <AppIcon appId={w.appId} size={28} />
                <span>{app?.name}</span>
              </div>
            );
          })}
          {windows.length ? <p className="switcher-hint">Tap an app to open it · flick it up to quit</p> : <p className="switcher-empty">No open apps</p>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * The bottom edge of the screen. Drag up from it to open the app switcher from the home screen. With a mouse or
 * trackpad it is a bar that shows on hover, sits above windows, and also opens the switcher on a click.
 */
export function HomeEdge() {
  const fine = useFinePointer();
  const start = useRef<{ y: number; x: number } | null>(null);
  const setSwitcher = useUi((s) => s.setSwitcher);
  const hasWindows = useWindows((s) => s.windows.length > 0);
  if (!hasWindows) return null;
  const down = (e: RPointerEvent) => {
    if (e.button !== 0) return;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer */
    }
    start.current = { y: e.clientY, x: e.clientX };
  };
  const up = (e: RPointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dy = s.y - e.clientY;
    const click = fine && Math.hypot(e.clientX - s.x, dy) < 6;
    if (dy > 40 || click) setSwitcher(true);
  };
  return (
    <div
      className={`home-edge${fine ? ' fine' : ''}`}
      role={fine ? 'button' : undefined}
      aria-label={fine ? 'Show open apps' : undefined}
      aria-hidden={fine ? undefined : true}
      title={fine ? 'Open apps' : undefined}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={() => (start.current = null)}
    >
      {fine && <i />}
    </div>
  );
}
