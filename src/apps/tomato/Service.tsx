import { useEffect, useState } from 'react';
import { useWindowVisible } from '@/os/windows/visibility';
import type { EndReason } from './model';
import { chime } from './sound';
import { focusMsOf, STALE_MS, useFocus } from './store';

/**
 * The timer only runs while Tomato is in front:
 * - sent to the background (minimized, or covered by another app on a phone) → the session ends and is logged;
 * - closed (×, the app switcher, the memory manager) → the same;
 * - the browser tab hidden or the screen locked → it keeps running, since alexOS itself didn't move Tomato away;
 * - the page closed or reloaded → it ends where the app was last seen (its heartbeat), once the page loads again.
 * The app switcher still shows Tomato, so it keeps running there too.
 */
export function TomatoService() {
  const status = useFocus((s) => s.status);
  useEffect(() => {
    if (status === 'idle') return;
    let visibleSince = document.visibilityState === 'visible' ? Date.now() : Infinity;
    const onVisibility = () => (visibleSince = document.visibilityState === 'visible' ? Date.now() : Infinity);
    document.addEventListener('visibilitychange', onVisibility);
    const id = setInterval(() => {
      const s = useFocus.getState();
      if (s.status === 'idle') return;
      if (s.status === 'running' && focusMsOf(s) >= s.setMs) {
        s.stop('done');
        chime();
        return;
      }
      // Timers are throttled in a hidden tab, so only trust a missing heartbeat once the page has been visible a while.
      const t = Date.now();
      if (t - visibleSince > 4000 && t - s.lastSeen > STALE_MS) s.stop('closed', s.lastSeen);
    }, 250);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [status]);
  return null;
}

let mounted = 0;
const end = (reason: EndReason) => useFocus.getState().status !== 'idle' && useFocus.getState().stop(reason);

/** The app side of the rule above: end the session when Tomato leaves the front, and beat while it's there. */
export function useForegroundRule() {
  const visible = useWindowVisible();
  const status = useFocus((s) => s.status);

  useEffect(() => {
    if (!visible) end('background');
  }, [visible]);

  // Deferred a tick so React's development remount doesn't count as closing the app.
  useEffect(() => {
    mounted++;
    return () => {
      mounted--;
      setTimeout(() => mounted === 0 && end('closed'), 0);
    };
  }, []);

  useEffect(() => {
    if (status === 'idle' || !visible) return;
    const beat = () => useFocus.getState().beat();
    beat();
    const id = setInterval(beat, 2000);
    window.addEventListener('pagehide', beat);
    document.addEventListener('visibilitychange', beat);
    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', beat);
      document.removeEventListener('visibilitychange', beat);
    };
  }, [status, visible]);
}

/** Ring on the Tomato icon showing how far the session is. */
export function useTomatoProgress(): number | null {
  const s = useFocus();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (s.status !== 'running') return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [s.status]);
  if (s.status === 'idle') return null;
  return Math.min(1, focusMsOf(s) / s.setMs);
}
