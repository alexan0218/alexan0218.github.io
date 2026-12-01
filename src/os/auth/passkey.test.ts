import { describe, expect, it } from 'vitest';
import { b64url, derToRaw, verify } from './passkey';
import type { AdminPasskey } from './admin.config';

const enc = new TextEncoder();

function rawToDer(raw: Uint8Array) {
  const int = (b: Uint8Array) => {
    let i = 0;
    while (i < b.length - 1 && b[i] === 0) i++;
    let v = b.slice(i);
    if (v[0] & 0x80) v = Uint8Array.from([0, ...v]);
    return [0x02, v.length, ...v];
  };
  const body = [...int(raw.slice(0, 32)), ...int(raw.slice(32))];
  return Uint8Array.from([0x30, body.length, ...body]);
}

async function makeAssertion(opts: { rpId: string; origin: string; challenge: Uint8Array; flags?: number }) {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', kp.publicKey));
  const key: AdminPasskey = { id: 'abc', publicKey: b64url.encode(spki), alg: -7, rpId: opts.rpId };
  const clientDataJSON = enc.encode(JSON.stringify({ type: 'webauthn.get', challenge: b64url.encode(opts.challenge), origin: opts.origin }));
  const rpHash = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(opts.rpId)));
  const authenticatorData = new Uint8Array(37);
  authenticatorData.set(rpHash, 0);
  authenticatorData[32] = opts.flags ?? 0x05;
  const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', clientDataJSON));
  const signed = new Uint8Array([...authenticatorData, ...clientHash]);
  const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, signed));
  return { key, parts: { clientDataJSON, authenticatorData, signature: rawToDer(raw) } };
}

describe('passkey verification', () => {
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const site = { rpId: 'alexan0218.github.io', origin: 'https://alexan0218.github.io' };

  it('accepts a valid ES256 assertion', async () => {
    const { key, parts } = await makeAssertion({ ...site, challenge });
    expect(await verify(parts, key, { challenge, origin: site.origin })).toBeNull();
  });

  it('rejects a replayed challenge, wrong origin, missing user verification and tampering', async () => {
    const { key, parts } = await makeAssertion({ ...site, challenge });
    expect(await verify(parts, key, { challenge: new Uint8Array(32), origin: site.origin })).toBe('challenge mismatch');
    expect(await verify(parts, key, { challenge, origin: 'https://evil.example' })).toBe('origin mismatch');
    const noUv = await makeAssertion({ ...site, challenge, flags: 0x01 });
    expect(await verify(noUv.parts, noUv.key, { challenge, origin: site.origin })).toBe('user not verified');
    const tampered = { ...parts, authenticatorData: Uint8Array.from(parts.authenticatorData) };
    tampered.authenticatorData[36] ^= 1;
    expect(await verify(tampered, key, { challenge, origin: site.origin })).toBe('bad signature');
    const other = await makeAssertion({ ...site, challenge });
    expect(await verify(parts, other.key, { challenge, origin: site.origin })).toBe('bad signature');
  });

  it('round-trips base64url and DER', () => {
    const bytes = crypto.getRandomValues(new Uint8Array(65));
    expect(b64url.decode(b64url.encode(bytes))).toEqual(bytes);
    const raw = crypto.getRandomValues(new Uint8Array(64));
    raw[0] = 0;
    raw[32] = 0x90;
    expect(derToRaw(rawToDer(raw))).toEqual(raw);
  });
});
