import { motion } from 'motion/react';
import { Suspense, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode, type WheelEvent as RWheelEvent } from 'react';
import { Icon } from '../icons';
import { getApp } from '../registry';
import type { CardSlot } from '../shell/switcherLayout';
import { useSystem } from '../store/system';
import { useUi } from '../store/ui';
import { maxBounds, STATUS_H, useWindows, type WinState } from '../store/windows';
import { useFinePointer } from '../useFinePointer';
import { useViewport } from '../useViewport';

/** normal: on screen. hidden: running in the background. card: shown as a card in the app switcher. */
export type WinMode = 'normal' | 'hidden' | 'card';
type DragMode = 'move' | 'e' | 's' | 'se';

const DOUBLE_TAP_MS = 320;
/** Drag the bottom bar up at least this far (or flick it) to send the app to the background. */
const BACKGROUND_PX = 90;
/** Touch only: drag up at least this far and hold still this long to open the app switcher. */
const SWITCHER_PX = 70;
const HOLD_MS = 380;
/** Switcher cards: flick up at least this far, or this fast (px/ms), to quit the app. */
const QUIT_PX = 110;
const QUIT_SPEED = 0.5;

interface Props {
  win: WinState;
  mode: WinMode;
  card?: CardSlot;
  scrollRange?: [number, number];
  active: boolean;
  phone: boolean;
  children: ReactNode;
}

export function Window({ win, mode, card, scrollRange, active, phone, children }: Props) {
  const vp = useViewport(); // re-render on resize so maximized and phone bounds follow the screen
  const fine = useFinePointer();
  const app = getApp(win.appId)!;
  const { focus, close, minimize, toggleMaximize, restoreTo, setBounds } = useWindows.getState();
  const reduce = useSystem((s) => s.reduceMotion);
  const sectionRef = useRef<HTMLElement>(null);
  const drag = useRef<{ mode: DragMode; sx: number; sy: number; x: number; y: number; w: number; h: number; moved: boolean } | null>(null);
  const [live, setLive] = useState(false);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);

  const bounds = phone ? { x: 0, y: 0, w: vp.w, h: vp.h } : win.maximized ? maxBounds() : win;

  // ----- move and resize (title bar and edges) -----
  const start = (m: DragMode) => (e: RPointerEvent) => {
    if (phone || mode !== 'normal' || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    focus(win.id);
    capture(e);
    drag.current = { mode: m, sx: e.clientX, sy: e.clientY, x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h, moved: false };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      d.moved = true;
      setLive(true);
      if (win.maximized) {
        if (d.mode === 'move') {
          // Dragging a maximized window restores its size under the pointer, keeping the grab point.
          const ratio = (d.sx - d.x) / d.w;
          d.w = win.w;
          d.h = win.h;
          d.x = Math.round(d.sx - ratio * win.w);
          d.y = STATUS_H + 6;
        }
        restoreTo(win.id, { x: d.x, y: d.y, w: d.w, h: d.h });
      }
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (d.mode === 'move') {
      setBounds(win.id, {
        x: Math.round(Math.min(vw - 80, Math.max(80 - d.w, d.x + dx))),
        y: Math.round(Math.min(vh - 60, Math.max(STATUS_H, d.y + dy))),
      });
    } else {
      const w = d.mode === 's' ? d.w : Math.max(app.minSize.w, Math.min(vw - d.x, d.w + dx));
      const h = d.mode === 'e' ? d.h : Math.max(app.minSize.h, Math.min(vh - d.y, d.h + dy));
      setBounds(win.id, { w: Math.round(w), h: Math.round(h) });
    }
  };
  const end = (e: RPointerEvent) => {
    const d = drag.current;
    drag.current = null;
    setLive(false);
    // Double-tap (or double-click) the top bar to maximize; again to restore.
    if (d && d.mode === 'move' && !d.moved && !phone) {
      const now = performance.now();
      const prev = lastTap.current;
      if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 24) {
        lastTap.current = null;
        toggleMaximize(win.id);
      } else lastTap.current = { t: now, x: e.clientX, y: e.clientY };
    }
  };

  // ----- bottom bar: drag up to send to the background; on touch, drag up and hold for the app switcher -----
  const [pull, setPull] = useState(0);
  const grab = useRef<{ sy: number; mouse: boolean; samples: { y: number; t: number }[]; hold: ReturnType<typeof setTimeout> | null; switched: boolean } | null>(null);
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
  const grabDown = (e: RPointerEvent) => {
    if (e.button !== 0 || mode !== 'normal') return;
    e.preventDefault();
    e.stopPropagation();
    capture(e);
    grab.current = { sy: e.clientY, mouse: e.pointerType === 'mouse', samples: [{ y: e.clientY, t: performance.now() }], hold: null, switched: false };
  };
  const grabMove = (e: RPointerEvent) => {
    const g = grab.current;
    if (!g || g.switched) return;
    const dy = Math.max(0, g.sy - e.clientY);
    const last = g.samples[g.samples.length - 1];
    g.samples = [...g.samples.slice(-5), { y: e.clientY, t: performance.now() }];
    setPull(dy);
    // Any real movement restarts the "hold still" timer.
    if (Math.abs(e.clientY - last.y) > 2) armHold(dy);
  };
  const grabUp = (e: RPointerEvent) => {
    const g = grab.current;
    grab.current = null;
    if (!g) return;
    if (g.hold) clearTimeout(g.hold);
    setPull(0);
    if (g.switched) return;
    const dy = Math.max(0, g.sy - e.clientY);
    const speed = upwardSpeed(g.samples, e.clientY);
    if (dy >= BACKGROUND_PX || (dy > 30 && speed > 0.5)) minimize(win.id);
  };

  // ----- switcher card: tap to open, flick up to quit, drag sideways to scroll -----
  const cardDrag = useRef<{ sx: number; sy: number; axis: 'x' | 'y' | null; scroll0: number; samples: { y: number; t: number }[] } | null>(null);
  // The flick moves the card (and its label) straight in the DOM: no React render per pointer move.
  const setLift = (dy: number | null) => {
    const el = sectionRef.current;
    const label = document.querySelector<HTMLElement>(`[data-label="${win.id}"]`);
    for (const node of [el, label]) node?.classList.toggle('lifting', dy !== null);
    el?.style.setProperty('--pull', String(dy === null ? 0 : -dy));
    if (label) label.style.translate = dy === null ? '' : `0 ${dy}px`;
  };
  const setScrollX = useUi((s) => s.setScrollX);
  const clampScroll = (x: number) => (scrollRange ? Math.max(scrollRange[0], Math.min(scrollRange[1], x)) : 0);
  const cardDown = (e: RPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    capture(e);
    cardDrag.current = { sx: e.clientX, sy: e.clientY, axis: null, scroll0: useUi.getState().scrollX, samples: [{ y: e.clientY, t: performance.now() }] };
  };
  const cardMove = (e: RPointerEvent) => {
    const c = cardDrag.current;
    if (!c) return;
    const dx = e.clientX - c.sx;
    const dy = e.clientY - c.sy;
    if (!c.axis) {
      if (Math.hypot(dx, dy) < 6) return;
      c.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    }
    c.samples = [...c.samples.slice(-5), { y: e.clientY, t: performance.now() }];
    if (c.axis === 'y') setLift(Math.min(0, dy) + Math.max(0, dy) * 0.15);
    else setScrollX(clampScroll(c.scroll0 + dx));
  };
  const cardUp = (e: RPointerEvent) => {
    const c = cardDrag.current;
    cardDrag.current = null;
    if (!c) return;
    if (!c.axis) {
      focus(win.id);
      useUi.getState().setSwitcher(false);
      return;
    }
    if (c.axis === 'y') {
      const dy = e.clientY - c.sy;
      // Quit: the card keeps its lifted position and flies off from there. Otherwise it springs back.
      if (dy < -QUIT_PX || (dy < -30 && upwardSpeed(c.samples, e.clientY) > QUIT_SPEED)) close(win.id);
      else setLift(null);
    }
  };
  const cardWheel = (e: RWheelEvent) => setScrollX(clampScroll(useUi.getState().scrollX - (e.deltaX || e.deltaY)));

  // ----- placement -----
  let geo = { left: bounds.x, top: bounds.y, width: bounds.w, height: bounds.h };
  let scale = 1;
  let z = win.z;
  if (mode === 'card' && card) {
    // Cards scale around the center, so offset by the shrink to put the visual corner at the slot.
    scale = card.scale;
    geo = { left: card.left - (card.w * (1 - scale)) / 2, top: card.top - (card.h * (1 - scale)) / 2, width: card.w, height: card.h };
    z = 1000 + card.index;
  }
  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, stiffness: 360, damping: 36 };
  const instant = { duration: 0 };
  const showClose = fine && mode === 'normal';

  return (
    <motion.section
      ref={sectionRef}
      role="dialog"
      aria-label={app.name}
      aria-hidden={mode === 'hidden' || undefined}
      className={[
        'win',
        app.solidBody && 'solid',
        !active && mode === 'normal' && 'inactive',
        win.maximized && !phone && mode === 'normal' && 'maximized',
        pull && 'pulling',
        mode === 'card' && 'card',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        pointerEvents: mode === 'hidden' ? 'none' : 'auto',
        display: mode === 'hidden' ? 'none' : undefined,
        zIndex: z,
        ['--pull' as string]: mode === 'card' ? 0 : pull,
      }}
      initial={reduce ? false : { opacity: 0, scale: phone ? 0.96 : 0.92, y: phone ? 30 : 10, ...geo }}
      animate={{ opacity: 1, scale, y: 0, ...geo }}
      exit={reduce ? undefined : mode === 'card' ? { opacity: 0, y: -360, transition: { duration: 0.22 } } : { opacity: 0, scale: 0.86, y: -40, transition: { duration: 0.2 } }}
      // Position and size follow the pointer instantly while dragging; maximize, restore and the switcher animate.
      transition={{ default: spring, ...(live ? { left: instant, top: instant, width: instant, height: instant } : {}) }}
      onPointerDownCapture={() => mode === 'normal' && focus(win.id)}
      data-window={win.appId}
    >
      <div className="titlebar" onPointerDown={start('move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        {showClose && (
          <button className="win-close" aria-label={`Close ${app.name}`} onClick={() => close(win.id)}>
            <Icon name="close" size={12} weight={2.4} />
          </button>
        )}
        <span className="title">{app.name}</span>
      </div>
      <div className="win-body" inert={mode !== 'normal'}>
        <Suspense fallback={<div className="loading">Opening {app.name}…</div>}>{children}</Suspense>
      </div>
      {mode === 'normal' && !phone && (
        <>
          <div className="resize e" onPointerDown={start('e')} onPointerMove={move} onPointerUp={end} />
          <div className="resize s" onPointerDown={start('s')} onPointerMove={move} onPointerUp={end} />
          <div className="resize se" onPointerDown={start('se')} onPointerMove={move} onPointerUp={end} />
        </>
      )}
      {mode === 'normal' && (
        <div
          className="win-grabber"
          aria-label={`Drag up to send ${app.name} to the background`}
          onPointerDown={grabDown}
          onPointerMove={grabMove}
          onPointerUp={grabUp}
          onPointerCancel={grabUp}
        >
          <i />
        </div>
      )}
      {mode === 'card' && (
        <div
          className="card-hit"
          role="button"
          aria-label={`${app.name}. Tap to open, flick up to quit.`}
          onPointerDown={cardDown}
          onPointerMove={cardMove}
          onPointerUp={cardUp}
          onPointerCancel={() => {
            cardDrag.current = null;
            setLift(null);
          }}
          onWheel={cardWheel}
          data-card={win.appId}
        />
      )}
    </motion.section>
  );
}

/** Upward speed in px/ms over the last ~120 ms of samples. */
function upwardSpeed(samples: { y: number; t: number }[], y: number): number {
  const now = performance.now();
  const ref = samples.find((s) => now - s.t < 120) ?? samples[0];
  return (ref.y - y) / Math.max(1, now - ref.t);
}

/** Keep receiving pointer events outside the element while dragging. Some browsers throw for synthetic pointers. */
function capture(e: { currentTarget: EventTarget; pointerId: number }) {
  try {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  } catch {
    /* not capturable: events still arrive while the pointer stays over the element */
  }
}
