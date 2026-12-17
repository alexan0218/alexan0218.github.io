import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistStorage } from '../store/storage';
import type { Session } from './api';

/** How one app's progress stands against the account. */
export interface AppSync {
  state: 'idle' | 'saving' | 'offline' | 'error';
  /** When it last matched the account (ms epoch), 0 = not yet. */
  at: number;
  error?: string;
}

interface AccountState {
  /** Display name of the account this browser is (or was) logged in to; null = never / logged out. */
  name: string | null;
  /** Session token; null once the session has ended. */
  token: string | null;
  createdAt: number;
  loggedInAt: number;
  expiresAt: number;
  /** Not persisted. */
  sync: Record<string, AppSync>;
  setSession: (s: Session) => void;
  /** The session ended (7 days passed, or the server no longer knows it): keep the name to log in again. */
  expire: () => void;
  clear: () => void;
  setSync: (app: string, s: AppSync) => void;
}

export const ACCOUNT_KEY = 'alexos.account';

/** This browser's login. Saved in localStorage so it survives closing the browser; it lasts 7 days from login. */
export const useAccount = create<AccountState>()(
  persist(
    (set, get) => ({
      name: null,
      token: null,
      createdAt: 0,
      loggedInAt: 0,
      expiresAt: 0,
      sync: {},
      setSession: (s) => set({ name: s.user.name, token: s.token, createdAt: s.user.createdAt, loggedInAt: s.loggedInAt, expiresAt: s.expiresAt, sync: {} }),
      expire: () => set({ token: null, sync: {} }),
      clear: () => set({ name: null, token: null, createdAt: 0, loggedInAt: 0, expiresAt: 0, sync: {} }),
      setSync: (app, s) => set({ sync: { ...get().sync, [app]: s } }),
    }),
    {
      name: ACCOUNT_KEY,
      storage: persistStorage,
      partialize: (s) => ({ name: s.name, token: s.token, createdAt: s.createdAt, loggedInAt: s.loggedInAt, expiresAt: s.expiresAt }),
    },
  ),
);

export type AccountStatus = 'out' | 'in' | 'expired';
export const accountStatus = (s: { name: string | null; token: string | null; expiresAt: number }, now = Date.now()): AccountStatus =>
  !s.name ? 'out' : s.token && s.expiresAt > now ? 'in' : 'expired';

/** The live session's token, or null. */
export const liveToken = (now = Date.now()) => {
  const s = useAccount.getState();
  return accountStatus(s, now) === 'in' ? s.token : null;
};

/** Account key (case-insensitive name) of the logged-in user, or null. */
export const userKey = (name: string) => name.toLowerCase();

/** Name of the logged-in account, for "saved to your account" notes. Null when logged out or the session ended. */
export const useLiveAccountName = () => useAccount((s) => (accountStatus(s) === 'in' ? s.name : null));

// Keep alexOS tabs in step: log in or out in one, and the others follow.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === ACCOUNT_KEY) void useAccount.persist.rehydrate();
  });
}
