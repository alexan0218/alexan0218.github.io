import { allowedKeys, b64url, passkeysSupported, verify } from '@/os/auth/passkey';
import { ADMIN_SESSION_MS, useSystem } from '@/os/store/system';
import { API_URL } from './api.config';
import { parseDeck, type Deck } from './deck';

async function post(path: string, body: unknown): Promise<Response> {
  try {
    return await fetch(`${API_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  } catch (e) {
    throw new Error('Couldn’t reach the card server. Check your connection and try again.', { cause: e });
  }
}

async function errorOf(r: Response): Promise<string> {
  try {
    const j = (await r.json()) as { error?: string };
    if (j.error) return j.error;
  } catch {
    /* fall through */
  }
  return `The card server answered ${r.status}.`;
}

/**
 * Unlock a deck: get a single-use challenge, sign it with a passkey on this device (Touch ID / Face ID),
 * and trade the signature for the deck. The same signature also starts the alexOS admin session, so
 * Terminal and other admin apps open without a second prompt.
 */
export async function unlockDeck(name = 'coding'): Promise<Deck> {
  if (!passkeysSupported()) throw new Error('This browser can’t use passkeys. Try Safari, Chrome or Edge on a device with Touch ID, Face ID or Windows Hello.');
  const keys = allowedKeys();
  if (!keys.length) throw new Error('These cards are private, and no passkey is set up for this site.');

  const ch = await post('challenge', {});
  if (!ch.ok) throw new Error(await errorOf(ch));
  const { challenge } = (await ch.json()) as { challenge: string };
  const challengeBytes = b64url.decode(challenge);

  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.get({
      publicKey: {
        challenge: challengeBytes,
        rpId: location.hostname,
        allowCredentials: keys.map((k) => ({ type: 'public-key', id: b64url.decode(k.id) })),
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
  } catch (e) {
    if ((e as DOMException).name === 'NotAllowedError') throw new Error('Unlock was cancelled, timed out, or this device has no passkey for these cards.', { cause: e });
    throw new Error('This device could not use a passkey.', { cause: e });
  }
  if (!cred) throw new Error('Unlock was cancelled.');

  const r = cred.response as AuthenticatorAssertionResponse;
  const parts = {
    clientDataJSON: new Uint8Array(r.clientDataJSON),
    authenticatorData: new Uint8Array(r.authenticatorData),
    signature: new Uint8Array(r.signature),
  };
  const id = b64url.encode(cred.rawId);
  const res = await post('deck', {
    deck: name,
    credential: { id, clientDataJSON: b64url.encode(parts.clientDataJSON), authenticatorData: b64url.encode(parts.authenticatorData), signature: b64url.encode(parts.signature) },
  });
  if (!res.ok) throw new Error(await errorOf(res));
  const deck = parseDeck(await res.json());

  const key = keys.find((k) => k.id === id);
  if (key && (await verify(parts, key, { challenge: challengeBytes, origin: location.origin })) === null) {
    useSystem.getState().set({ adminUntil: Date.now() + ADMIN_SESSION_MS });
  }
  return deck;
}
