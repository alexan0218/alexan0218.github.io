import { AnimatePresence } from 'motion/react';
import { getApp } from '../registry';
import { LockSheet } from '../shell/LockSheet';
import { cardLayout } from '../shell/switcherLayout';
import { isAdmin, useSystem } from '../store/system';
import { useUi } from '../store/ui';
import { topWindow, useWindows } from '../store/windows';
import { useViewport } from '../useViewport';
import { WindowVisible } from './visibility';
import { Window, type WinMode } from './Window';

/**
 * Every open app stays mounted, like a background app on iOS: it keeps its state and can show a live preview.
 * Background windows are hidden; in the app switcher every window becomes a scaled-down card.
 */
export function WindowLayer({ phone }: { phone: boolean }) {
  const windows = useWindows((s) => s.windows);
  const admin = useSystem(isAdmin);
  const switcher = useUi((s) => s.switcher);
  const scrollX = useUi((s) => s.scrollX);
  const vp = useViewport();
  const top = topWindow(windows);
  const cards = switcher ? cardLayout(windows, vp.w, vp.h, phone, scrollX) : null;
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: switcher ? 8600 : 100 }}>
      <AnimatePresence>
        {windows.map((w) => {
          const app = getApp(w.appId)!;
          const App = app.component;
          // On phones only the front app is shown, full screen.
          const mode: WinMode = cards ? 'card' : w.minimized || (phone && w.id !== top?.id) ? 'hidden' : 'normal';
          return (
            <Window key={w.id} win={w} mode={mode} card={cards?.slots[w.id]} scrollRange={cards?.range} active={w.id === top?.id} phone={phone}>
              <WindowVisible.Provider value={mode !== 'hidden'}>
                {app.requiresAdmin && !admin ? <LockSheet appName={app.name} windowId={w.id} /> : <App windowId={w.id} args={w.args} />}
              </WindowVisible.Provider>
            </Window>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
