import { findApp } from './registry';
import type { AppArgs } from './types';

/** `?open=timemachine&path=/legacy/project1.html` → { appId, args } */
export function parseDeepLink(search = location.search): { appId: string; args: AppArgs } | null {
  const q = new URLSearchParams(search);
  const open = q.get('open');
  if (!open) return null;
  const app = findApp(open);
  if (!app) return null;
  const args: AppArgs = {};
  q.forEach((v, k) => {
    if (k !== 'open') args[k] = v;
  });
  return { appId: app.id, args };
}

export function linkFor(appId: string | undefined, args: AppArgs = {}): string {
  if (!appId) return location.pathname;
  const q = new URLSearchParams({ open: appId, ...args });
  return `${location.pathname}?${q.toString()}`;
}

/** Keep the address bar pointing at the front app so the URL is shareable. */
export function syncUrl(appId: string | undefined, args: AppArgs = {}) {
  const next = linkFor(appId, args);
  if (next !== location.pathname + location.search) {
    try {
      history.replaceState(null, '', next);
    } catch {
      /* ignore */
    }
  }
}
