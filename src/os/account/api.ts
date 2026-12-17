import { ACCOUNTS_URL } from './config';

/** A failed call. status 0 = the server couldn't be reached (offline). */
export class AccountError extends Error {
  constructor(message: string, readonly status: number, readonly body?: unknown) {
    super(message);
  }
}

export interface Session {
  token: string;
  user: { name: string; createdAt: number };
  loggedInAt: number;
  expiresAt: number;
}

/** What an account holds for one app. doc is null before the first save; rev counts saves. */
export interface Saved {
  doc: unknown;
  rev: number;
  updatedAt: number;
}

async function call<T>(method: string, path: string, body?: unknown, token?: string | null, keepalive = false): Promise<T> {
  let r: Response;
  try {
    r = await fetch(ACCOUNTS_URL.replace(/\/$/, '') + path, {
      method,
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      keepalive,
    });
  } catch (e) {
    throw new AccountError('Couldn’t reach the account server. Check your connection.', 0, e);
  }
  let j: unknown = null;
  try {
    j = await r.json();
  } catch {
    /* no body */
  }
  if (!r.ok) {
    const msg = j && typeof j === 'object' && typeof (j as { error?: unknown }).error === 'string' ? (j as { error: string }).error : `The account server answered ${r.status}.`;
    throw new AccountError(msg, r.status, j);
  }
  return j as T;
}

export const accountsApi = {
  register: (username: string, password: string) => call<Session>('POST', '/register', { username, password }),
  login: (username: string, password: string) => call<Session>('POST', '/login', { username, password }),
  logout: (token: string) => call<{ ok: true }>('POST', '/logout', undefined, token, true),
  getData: (token: string, app: string) => call<Saved>('GET', `/data/${app}`, undefined, token),
  /** Save against the revision last read. Throws AccountError 409 (body = what's saved now) if someone saved in between. */
  putData: (token: string, app: string, doc: unknown, rev: number, keepalive = false) =>
    call<{ rev: number; updatedAt: number }>('PUT', `/data/${app}`, { doc, rev }, token, keepalive),
};
export type AccountsApi = typeof accountsApi;
