import { useEffect, useState } from 'react';

/** Current time, re-rendering every `ms` (aligned to the interval boundary). */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(new Date());
      t = setTimeout(tick, ms - (Date.now() % ms) + 5);
    };
    t = setTimeout(tick, ms - (Date.now() % ms) + 5);
    return () => clearTimeout(t);
  }, [ms]);
  return now;
}

export const fmtTime = (d: Date, tz?: string) =>
  d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
export const fmtDate = (d: Date, style: 'short' | 'long' = 'short') =>
  style === 'short'
    ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).replace(',', '')
    : d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
