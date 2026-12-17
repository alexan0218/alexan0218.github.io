import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { sync, watchExpiry } from './os/account';
import { apps } from './os/registry';
import { Notice } from './os/shell/Notice';
import { Springboard } from './os/shell/Springboard';
import { StatusBar } from './os/shell/StatusBar';
import { HomeEdge, Switcher } from './os/shell/Switcher';
import { Wallpaper } from './os/shell/Wallpaper';
import { ACCENTS, useSystem } from './os/store/system';
import { topWindow, useWindows } from './os/store/windows';
import { parseDeepLink, syncUrl } from './os/url';
import { useMemoryManager } from './os/useMemoryManager';
import { useViewport } from './os/useViewport';
import { WindowLayer } from './os/windows/WindowLayer';

export function App() {
  const { ff } = useViewport();
  const phone = ff === 'phone';
  const accent = useSystem((s) => s.accent);
  const glass = useSystem((s) => s.glass);
  const reduceMotion = useSystem((s) => s.reduceMotion);
  const editing = useSystem((s) => s.editing);
  const top = useWindows((s) => topWindow(s.windows));

  // Theme tokens from settings.
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--accent', ACCENTS.find((a) => a.id === accent)?.hex ?? '#FFB23E');
    root.setProperty('--glass-a', String(0.14 + glass * 0.5));
  }, [accent, glass]);

  // Deep link or first visit.
  useEffect(() => {
    const link = parseDeepLink();
    const { open } = useWindows.getState();
    if (link) open(link.appId, link.args);
    else if (!useSystem.getState().visited) open('about');
    useSystem.getState().set({ visited: true });
  }, []);

  useEffect(() => syncUrl(top?.appId, top?.args), [top?.appId, top?.args]);

  // Logged in: keep Roadmap and Flashcards progress in step with the account.
  useEffect(() => {
    const stopSync = sync.start();
    const stopExpiry = watchExpiry();
    return () => {
      stopSync();
      stopExpiry();
    };
  }, []);
  useMemoryManager(phone);

  const stopEditing = () => useSystem.getState().set({ editing: false });
  const [gallery, setGallery] = useState(false);
  useEffect(() => {
    if (!editing) setGallery(false);
  }, [editing]);

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'}>
      <div className={phone ? 'phone' : ff}>
        <Wallpaper onClick={editing ? stopEditing : undefined} />
        <Springboard gallery={gallery} onCloseGallery={() => setGallery(false)} />
        <HomeEdge />
        <WindowLayer phone={phone} />
        <Switcher phone={phone} />
        <StatusBar onDone={stopEditing} onAddWidget={() => setGallery(true)} />
        <Notice />
        {apps.map((a) => a.service && <a.service key={a.id} />)}
      </div>
    </MotionConfig>
  );
}
