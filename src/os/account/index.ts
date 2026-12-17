import { flashcardsSync } from '@/apps/flashcards/sync';
import { roadmapSync } from '@/apps/roadmap/sync';
import { accountsApi } from './api';
import { accountStatus, liveToken, useAccount, userKey } from './store';
import { createSync } from './sync';

/** Apps whose progress is saved to the account. */
export const SYNCED_APPS = [roadmapSync, flashcardsSync];

const safeStorage = {
  getItem: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  setItem: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  },
  removeItem: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  },
};

export const sync = createSync({
  api: accountsApi,
  adapters: SYNCED_APPS,
  token: () => liveToken(),
  user: () => {
    const s = useAccount.getState();
    return accountStatus(s) === 'in' && s.name ? userKey(s.name) : null;
  },
  onStatus: (app, s) => useAccount.getState().setSync(app, s),
  onAuthLost: () => useAccount.getState().expire(),
  storage: safeStorage,
});

/** Log in (or create an account and log in), then bring this browser's progress and the account's together. */
export async function logIn(mode: 'login' | 'register', username: string, password: string) {
  const s = mode === 'login' ? await accountsApi.login(username, password) : await accountsApi.register(username, password);
  sync.prepareLogin(userKey(s.user.name));
  useAccount.getState().setSession(s);
  await sync.pullAll();
}

/**
 * Log out: save what's pending, end the session, and clear progress from this browser (it stays in the account).
 * Returns 'unsaved' without logging out if some changes couldn't be saved, unless `force`.
 */
export async function logOut(force = false): Promise<'done' | 'unsaved'> {
  const live = liveToken();
  if (!force && ((live && !(await sync.flush())) || (!live && sync.unsaved()))) return 'unsaved';
  useAccount.getState().clear();
  sync.reset();
  if (live) accountsApi.logout(live).catch(() => undefined);
  return 'done';
}

/** Session ends 7 days after login: notice it even if alexOS stays open. */
export function watchExpiry(): () => void {
  const t = setInterval(() => {
    const s = useAccount.getState();
    if (s.token && accountStatus(s) === 'expired') s.expire();
  }, 30_000);
  return () => clearInterval(t);
}
