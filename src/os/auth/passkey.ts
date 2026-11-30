import { ADMIN_PASSKEYS, type AdminPasskey } from './admin.config';

/**
 * Passkey (WebAuthn) gate for admin apps.
 *
 * In this static phase the assertion is verified in the browser against the public keys committed in
 * admin.config.ts. That proves the person holds the passkey, but a visitor could still skip the check
 * with devtools, so it only guards things that live in the visitor's own browser. When a server
 * exists, `verify` moves there (same inputs), and only the server acts on anything real.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64url = {
  encode(buf: ArrayBuffer | Uint8Array): string {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decode(s: string): Uint8Array<ArrayBuffer> {
    const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    const out = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  },
};

const sha256 = async (data: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));

/** ECDSA signatures from authenticators are DER; WebCrypto wants raw r||s. */
export function derToRaw(der: Uint8Array, size = 32): Uint8Array<ArrayBuffer> {
  if (der[0] !== 0x30) return new Uint8Array(der);
  let o = 2;
  if (der[1] & 0x80) o = 2 + (der[1] & 0x7f);
  const read = () => {
    if (der[o] !== 0x02) throw new Error('bad DER');
    const len = der[o + 1];
    let v = der.slice(o + 2, o + 2 + len);
    o += 2 + len;
    while (v.length > size && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(size);
    out.set(v, size - v.length);
    return out;
  };
  const r = read();
  const s = read();
  const raw = new Uint8Array(size * 2);
  raw.set(r, 0);
  raw.set(s, size);
  return raw;
}

function algParams(alg: number): { importAlg: AlgorithmIdentifier | EcKeyImportParams | RsaHashedImportParams; verifyAlg: AlgorithmIdentifier | EcdsaParams } {
  if (alg === -7) return { importAlg: { name: 'ECDSA', namedCurve: 'P-256' }, verifyAlg: { name: 'ECDSA', hash: 'SHA-256' } };
  if (alg === -257) return { importAlg: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verifyAlg: { name: 'RSASSA-PKCS1-v1_5' } };
  if (alg === -8) return { importAlg: { name: 'Ed25519' }, verifyAlg: { name: 'Ed25519' } };
  throw new Error(`Unsupported passkey algorithm ${alg}`);
}

export interface AssertionParts {
  clientDataJSON: Uint8Array<ArrayBuffer>;
  authenticatorData: Uint8Array<ArrayBuffer>;
  signature: Uint8Array<ArrayBuffer>;
}

/** Verify a WebAuthn assertion. Returns a reason string on failure, or null when valid. */
export async function verify(parts: AssertionParts, key: AdminPasskey, expected: { challenge: Uint8Array; origin: string }): Promise<string | null> {
  const client = JSON.parse(dec.decode(parts.clientDataJSON)) as { type: string; challenge: string; origin: string };
  if (client.type !== 'webauthn.get') return 'wrong ceremony type';
  if (client.challenge !== b64url.encode(expected.challenge)) return 'challenge mismatch';
  if (client.origin !== expected.origin) return 'origin mismatch';
  const ad = parts.authenticatorData;
  const rpHash = await sha256(enc.encode(key.rpId));
  if (!rpHash.every((b, i) => ad[i] === b)) return 'wrong site';
  const flags = ad[32];
  if (!(flags & 0x01)) return 'user not present';
  if (!(flags & 0x04)) return 'user not verified';
  const clientHash = await sha256(parts.clientDataJSON);
  const signed = new Uint8Array(ad.length + clientHash.length);
  signed.set(ad, 0);
  signed.set(clientHash, ad.length);
  const { importAlg, verifyAlg } = algParams(key.alg);
  const pub = await crypto.subtle.importKey('spki', b64url.decode(key.publicKey), importAlg, false, ['verify']);
  const sig = key.alg === -7 ? derToRaw(parts.signature) : parts.signature;
  const ok = await crypto.subtle.verify(verifyAlg, pub, sig, signed);
  return ok ? null : 'bad signature';
}

const DEV_KEYS = 'alexos.devPasskeys';

/** Keys usable on this host. In dev builds, keys created locally are also accepted (for testing). */
export function allowedKeys(host = location.hostname): AdminPasskey[] {
  let dev: AdminPasskey[] = [];
  if (import.meta.env.DEV) {
    try {
      dev = JSON.parse(localStorage.getItem(DEV_KEYS) ?? '[]');
    } catch {
      dev = [];
    }
  }
  return [...ADMIN_PASSKEYS, ...dev].filter((k) => k.rpId === host);
}

export const passkeysSupported = () => typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials;

/** Ask the device for a passkey and verify it. Resolves on success, throws with a readable message otherwise. */
export async function unlockWithPasskey(): Promise<void> {
  const keys = allowedKeys();
  if (!keys.length) throw new Error('No passkey is set up for this site yet.');
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  let cred: PublicKeyCredential | null;
  try {
    cred = (await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: location.hostname,
        allowCredentials: keys.map((k) => ({ type: 'public-key', id: b64url.decode(k.id) })),
        userVerification: 'required',
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
  } catch (e) {
    const name = (e as DOMException).name;
    if (name === 'NotAllowedError') throw new Error('Unlock was cancelled or timed out.', { cause: e });
    throw new Error('This device could not use a passkey.', { cause: e });
  }
  if (!cred) throw new Error('Unlock was cancelled.');
  const key = keys.find((k) => k.id === b64url.encode(cred.rawId));
  if (!key) throw new Error('That passkey is not on the admin list.');
  const r = cred.response as AuthenticatorAssertionResponse;
  const reason = await verify(
    { clientDataJSON: new Uint8Array(r.clientDataJSON), authenticatorData: new Uint8Array(r.authenticatorData), signature: new Uint8Array(r.signature) },
    key,
    { challenge, origin: location.origin },
  );
  if (reason) throw new Error(`Passkey check failed: ${reason}.`);
}

/** Create a passkey on this device and return the entry to paste into admin.config.ts. */
export async function createPasskey(label: string): Promise<AdminPasskey> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'alexOS', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'alex', displayName: 'Alex (alexOS admin)' },
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -8 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      timeout: 120_000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('Passkey setup was cancelled.');
  const r = cred.response as AuthenticatorAttestationResponse;
  const spki = r.getPublicKey?.();
  if (!spki) throw new Error('This browser does not expose the new public key. Try Safari, Chrome or Edge.');
  const entry: AdminPasskey = { id: b64url.encode(cred.rawId), publicKey: b64url.encode(spki), alg: r.getPublicKeyAlgorithm(), rpId: location.hostname, label };
  if (import.meta.env.DEV) {
    try {
      const cur = JSON.parse(localStorage.getItem(DEV_KEYS) ?? '[]') as AdminPasskey[];
      localStorage.setItem(DEV_KEYS, JSON.stringify([...cur, entry]));
    } catch {
      /* ignore */
    }
  }
  return entry;
}

export const configSnippet = (k: AdminPasskey) => `  ${JSON.stringify(k, null, 2).replace(/\n/g, '\n  ')},`;
