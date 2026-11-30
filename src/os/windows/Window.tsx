import { motion } from 'motion/react';
import { Suspense, useRef, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { Icon } from '../icons';
import { getApp } from '../registry';
import { STATUS_H, useWindows, type WinState } from '../store/windows';
import { useSystem } from '../store/system';

type Mode = 'move' | 'e' | 's' | 'se';

export function Window({ win, active, phone, children }: { win: WinState; active: boolean; phone: boolean; children: ReactNode }) {
  const app = getApp(win.appId)!;
  const { focus, close, minimize, toggleFullscreen, setBounds } = useWindows.getState();
  const reduce = useSystem((s) => s.reduceMotion);
  const drag = useRef<{ mode: Mode; sx: number; sy: number; x: number; y: number; w: number; h: number } | null>(null);

  const start = (mode: Mode) => (e: RPointerEvent) => {
    if (phone || win.fullscreen || e.button !== 0) return;
    if (mode === 'move' && (e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    focus(win.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, x: win.x, y: win.y, w: win.w, h: win.h };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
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
  const end = () => (drag.current = null);

  // Phone: swipe up on the home indicator (or tap it) goes home.
  const swipe = useRef<number | null>(null);

  const style = {
    pointerEvents: 'auto' as const,
    ...(phone
      ? { zIndex: win.z }
      : win.fullscreen
        ? { left: 0, top: STATUS_H, width: '100vw', height: `calc(100dvh - ${STATUS_H}px)`, zIndex: win.z }
        : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }),
  };

  return (
    <motion.section
      role="dialog"
      aria-label={app.name}
      className={`win${app.solidBody ? ' solid' : ''}${active ? '' : ' inactive'}${win.fullscreen ? ' fullscreen' : ''}`}
      style={style}
      initial={reduce ? false : { opacity: 0, scale: phone ? 0.96 : 0.92, y: phone ? 30 : 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={reduce ? undefined : { opacity: 0, scale: 0.92, transition: { duration: 0.16 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      onPointerDownCapture={() => focus(win.id)}
      data-window={win.appId}
    >
      <div className="titlebar" onPointerDown={start('move')} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        onDoubleClick={(e) => !phone && !(e.target as HTMLElement).closest('button') && toggleFullscreen(win.id)}>
        <div className="ctl">
          <button className="close" aria-label={`Close ${app.name}`} onClick={() => close(win.id)}>
            <Icon name="close" size={13} weight={2.2} />
          </button>
        </div>
        <span className="title">{app.name}</span>
        <div className="ctl">
          <button aria-label="Minimize" onClick={() => minimize(win.id)}>
            <Icon name="minimize" size={13} weight={2.2} />
          </button>
          {!phone && (
            <button aria-label={win.fullscreen ? 'Exit full screen' : 'Full screen'} onClick={() => toggleFullscreen(win.id)}>
              <Icon name={win.fullscreen ? 'shrink' : 'expand'} size={13} weight={2} />
            </button>
          )}
        </div>
      </div>
      <div className="win-body">
        <Suspense fallback={<div className="loading">Opening {app.name}…</div>}>{children}</Suspense>
      </div>
      {!phone && !win.fullscreen && (
        <>
          <div className="resize e" onPointerDown={start('e')} onPointerMove={move} onPointerUp={end} />
          <div className="resize s" onPointerDown={start('s')} onPointerMove={move} onPointerUp={end} />
          <div className="resize se" onPointerDown={start('se')} onPointerMove={move} onPointerUp={end} />
        </>
      )}
      {phone && (
        <div
          className="home-indicator"
          role="button"
          aria-label="Go home"
          onPointerDown={(e) => (swipe.current = e.clientY)}
          onPointerUp={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (s === null || s - e.clientY > 30 || Math.abs(s - e.clientY) < 8) minimize(win.id);
          }}
        >
          <i />
        </div>
      )}
    </motion.section>
  );
}
