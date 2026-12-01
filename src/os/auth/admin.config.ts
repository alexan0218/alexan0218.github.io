/**
 * Passkeys allowed to unlock admin apps (Terminal).
 *
 * To add a device: open the site on that device, open Terminal, tap "Set up a passkey on this device",
 * then paste the snippet it shows into this list and push. A passkey only works on the domain it was
 * created on (`rpId`), so create one on alexan0218.github.io for the live site.
 *
 * These are PUBLIC keys: committing them is safe.
 */
export interface AdminPasskey {
  /** Credential id, base64url. */
  id: string;
  /** SubjectPublicKeyInfo (DER), base64url. */
  publicKey: string;
  /** COSE algorithm: -7 ES256, -257 RS256, -8 EdDSA. */
  alg: number;
  rpId: string;
  label?: string;
}

export const ADMIN_PASSKEYS: AdminPasskey[] = [];
