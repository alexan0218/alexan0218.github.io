import { useCallback, useEffect, useState } from 'react';

type Tilt = { beta: number; gamma: number };

/** Optional device tilt (gyroscope). iOS asks for permission the first time. */
export function useTilt() {
  const [on, setOn] = useState(false);
  const [tilt, setTilt] = useState<Tilt | null>(null);
  const [error, setError] = useState<string | null>(null);
  const supported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches;

  useEffect(() => {
    if (!on) {
      setTilt(null);
      return;
    }
    let base: Tilt | null = null;
    const handler = (e: DeviceOrientationEvent) => {
      if (e.beta == null || e.gamma == null) return;
      const raw = { beta: (e.beta * Math.PI) / 180, gamma: (e.gamma * Math.PI) / 180 };
      base ??= raw; // whatever angle the phone is held at counts as "upright"
      setTilt({ beta: raw.beta - base.beta, gamma: raw.gamma - base.gamma });
    };
    window.addEventListener('deviceorientation', handler);
    return () => window.removeEventListener('deviceorientation', handler);
  }, [on]);

  const toggle = useCallback(async () => {
    if (on) return setOn(false);
    setError(null);
    const D = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<'granted' | 'denied'> };
    try {
      if (D.requestPermission && (await D.requestPermission()) !== 'granted') {
        setError('Motion access was not allowed.');
        return;
      }
      setOn(true);
    } catch {
      setError('This device can’t share its motion.');
    }
  }, [on]);

  return { supported, on, tilt, toggle, error };
}
