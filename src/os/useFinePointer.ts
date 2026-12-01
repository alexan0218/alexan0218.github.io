import { useSyncExternalStore } from 'react';

/** A mouse or trackpad that can hover: a desktop-style client. Touch screens get gestures instead of buttons. */
const QUERY = '(hover: hover) and (pointer: fine)';

const mql = () => (typeof window === 'undefined' ? null : window.matchMedia(QUERY));

function subscribe(cb: () => void) {
  const m = mql();
  m?.addEventListener('change', cb);
  return () => m?.removeEventListener('change', cb);
}

export function useFinePointer(): boolean {
  return useSyncExternalStore(subscribe, () => !!mql()?.matches, () => true);
}
