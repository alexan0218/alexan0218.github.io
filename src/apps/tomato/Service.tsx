import { useEffect, useState } from 'react';
import { MIN } from './model';
import { chime } from './sound';
import { focusMsOf, now, useFocus } from './store';

/** Runs while the site is open, even with the Tomato window closed: ends sessions at zero. */
export function TomatoService() {
  const status = useFocus((s) => s.status);
  useEffect(() => {
    if (status !== 'running') return;
    const id = setInterval(() => {
      const s = useFocus.getState();
      if (s.status === 'running' && focusMsOf(s) >= s.setMin * MIN) {
        s.stop(true);
        chime();
      }
    }, 500);
    return () => clearInterval(id);
  }, [status]);
  return null;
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
  return Math.min(1, focusMsOf(s, now()) / (s.setMin * MIN));
}
