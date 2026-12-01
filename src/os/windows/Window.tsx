import { motion } from 'motion/react';
import { Suspense, useRef, type ReactNode } from 'react';
import { Icon } from '../icons';
import { getApp } from '../registry';
import type { CardSlot } from '../shell/switcherLayout';
import { useSystem } from '../store/system';
import { maxBounds, useWindows, type WinState } from '../store/windows';
import { useFinePointer } from '../useFinePointer';
import { useViewport } from '../useViewport';
import { useBottomBar } from './useBottomBar';
import { useCardGestures } from './useCardGestures';
import { useMoveResize } from './useMoveResize';

/** normal: on screen. hidden: running in the background. card: shown as a card in the app switcher. */
export type WinMode = 'normal' | 'hidden' | 'card';

interface Props {
  win: WinState;
  mode: WinMode;
  card?: CardSlot;
  scrollRange?: [number, number];
  active: boolean;
  phone: boolean;
  children: ReactNode;
}

const INSTANT = { duration: 0 };

export function Window({ win, mode, card, scrollRange, active, phone, children }: Props) {
  const vp = useViewport(); // re-render on resize so maximized and phone bounds follow the screen
  const fine = useFinePointer();
  const reduce = useSystem((s) => s.reduceMotion);
  const app = getApp(win.appId)!;
  const { focus, close } = useWindows.getState();
  const sectionRef = useRef<HTMLElement>(null);

  const bounds = phone ? { x: 0, y: 0, w: vp.w, h: vp.h } : win.maximized ? maxBounds() : win;
  const normal = mode === 'normal';
  const moveResize = useMoveResize(win, app, bounds, normal && !phone);
  const bottomBar = useBottomBar(win, normal);
  const cardGestures = useCardGestures(win, sectionRef, scrollRange);

  // Placement. Cards scale around the center, so offset by the shrink to put the visual corner at the slot.
  let geo = { left: bounds.x, top: bounds.y, width: bounds.w, height: bounds.h };
  let scale = 1;
  let z = win.z;
  if (mode === 'card' && card) {
    scale = card.scale;
    geo = { left: card.left - (card.w * (1 - scale)) / 2, top: card.top - (card.h * (1 - scale)) / 2, width: card.w, height: card.h };
    z = 1000 + card.index;
  }
  const spring = reduce ? INSTANT : { type: 'spring' as const, stiffness: 360, damping: 36 };

  return (
    <motion.section
      ref={sectionRef}
      role="dialog"
      aria-label={app.name}
      aria-hidden={mode === 'hidden' || undefined}
      className={[
        'win',
        app.solidBody && 'solid',
        !active && normal && 'inactive',
        win.maximized && !phone && normal && 'maximized',
        bottomBar.pull && 'pulling',
        mode === 'card' && 'card',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        pointerEvents: mode === 'hidden' ? 'none' : 'auto',
        display: mode === 'hidden' ? 'none' : undefined,
        zIndex: z,
        ['--pull' as string]: mode === 'card' ? 0 : bottomBar.pull,
      }}
      initial={reduce ? false : { opacity: 0, scale: phone ? 0.96 : 0.92, y: phone ? 30 : 10, ...geo }}
      animate={{ opacity: 1, scale, y: 0, ...geo }}
      exit={reduce ? undefined : mode === 'card' ? { opacity: 0, y: -360, transition: { duration: 0.22 } } : { opacity: 0, scale: 0.86, y: -40, transition: { duration: 0.2 } }}
      // Position and size follow the pointer instantly while dragging; maximize, restore and the switcher animate.
      transition={{ default: spring, ...(moveResize.live ? { left: INSTANT, top: INSTANT, width: INSTANT, height: INSTANT } : {}) }}
      onPointerDownCapture={() => normal && focus(win.id)}
      data-window={win.appId}
    >
      <div className="titlebar" {...moveResize.handlers('move')}>
        {fine && normal && (
          <button className="win-close" aria-label={`Close ${app.name}`} onClick={() => close(win.id)}>
            <Icon name="close" size={12} weight={2.4} />
          </button>
        )}
        <span className="title">{app.name}</span>
      </div>
      <div className="win-body" inert={!normal}>
        <Suspense fallback={<div className="loading">Opening {app.name}…</div>}>{children}</Suspense>
      </div>
      {normal && !phone && (['e', 's', 'se'] as const).map((edge) => <div key={edge} className={`resize ${edge}`} {...moveResize.handlers(edge)} />)}
      {normal && (
        <div className="win-grabber" aria-label={`Drag up to send ${app.name} to the background`} {...bottomBar.handlers}>
          <i />
        </div>
      )}
      {mode === 'card' && (
        <div className="card-hit" role="button" aria-label={`${app.name}. Tap to open, flick up to quit.`} data-card={win.appId} {...cardGestures} />
      )}
    </motion.section>
  );
}
