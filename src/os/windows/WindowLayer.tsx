import { AnimatePresence } from 'motion/react';
import { getApp } from '../registry';
import { isAdmin, useSystem } from '../store/system';
import { topWindow, useWindows } from '../store/windows';
import { LockSheet } from '../shell/LockSheet';
import { Window } from './Window';

export function WindowLayer({ phone }: { phone: boolean }) {
  const windows = useWindows((s) => s.windows);
  const admin = useSystem(isAdmin);
  const top = topWindow(windows);
  // On phones only the front app is shown, full screen.
  const shown = windows.filter((w) => !w.minimized && (!phone || w.id === top?.id));
  return (
    <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 100 }}>
      <AnimatePresence>
        {shown.map((w) => {
          const app = getApp(w.appId)!;
          const App = app.component;
          return (
            <Window key={w.id} win={w} active={w.id === top?.id} phone={phone}>
              {app.requiresAdmin && !admin ? <LockSheet appName={app.name} windowId={w.id} /> : <App windowId={w.id} args={w.args} />}
            </Window>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
