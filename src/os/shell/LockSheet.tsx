import { useState } from 'react';
import { Icon } from '../icons';
import { allowedKeys, configSnippet, createPasskey, passkeysSupported, unlockWithPasskey } from '../auth/passkey';
import { ADMIN_SESSION_MS, useSystem } from '../store/system';
import { useWindows } from '../store/windows';

export function LockSheet({ appName, windowId }: { appName: string; windowId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snippet, setSnippet] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const configured = allowedKeys().length > 0;
  const supported = passkeysSupported();

  const unlock = async () => {
    setBusy(true);
    setError(null);
    try {
      await unlockWithPasskey();
      useSystem.getState().set({ adminUntil: Date.now() + ADMIN_SESSION_MS });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const setup = async () => {
    setBusy(true);
    setError(null);
    try {
      const k = await createPasskey(navigator.platform || 'device');
      setSnippet(configSnippet(k));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(snippet ?? '');
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const goHome = () => useWindows.getState().close(windowId);

  return (
    <div className="lock-scrim">
      <div className="lock-sheet" role="alertdialog" aria-labelledby="lock-title" aria-describedby="lock-desc">
        <div className={`fid${busy ? ' busy' : ''}`}>
          <Icon name="face" size={48} weight={1.6} />
        </div>
        {snippet ? (
          <>
            <h3 id="lock-title">Passkey created</h3>
            <p id="lock-desc">
              {import.meta.env.DEV
                ? 'It works on this dev server now. To use it on the site, add this entry to ADMIN_PASSKEYS in src/os/auth/admin.config.ts and push.'
                : 'Add this entry to ADMIN_PASSKEYS in src/os/auth/admin.config.ts and push. Unlock works once the site redeploys.'}
            </p>
            <pre>{snippet}</pre>
            <button className="btn primary" onClick={copy}>{copied ? 'Copied' : 'Copy entry'}</button>
            {import.meta.env.DEV && <button className="link" onClick={unlock}>Unlock now</button>}
          </>
        ) : (
          <>
            <h3 id="lock-title">{appName} is locked</h3>
            <p id="lock-desc">
              {!supported
                ? 'This browser can’t use passkeys. Try Safari, Chrome or Edge on a device with Face ID, Touch ID or Windows Hello.'
                : configured
                  ? `Only Alex can open the ${appName}. Use your passkey to unlock it on this device.`
                  : `Only Alex can open the ${appName}, and no passkey is set up for this site yet.`}
            </p>
            {error && <div className="err" role="alert">{error}</div>}
            {supported && configured && (
              <button className="btn primary" onClick={unlock} disabled={busy}>
                {busy ? 'Waiting for passkey…' : 'Unlock with passkey'}
              </button>
            )}
            {supported && !configured && (
              <button className="btn primary" onClick={setup} disabled={busy}>
                {busy ? 'Waiting for device…' : 'Set up a passkey on this device'}
              </button>
            )}
          </>
        )}
        <button className="link" onClick={goHome}>Not Alex? Go back home</button>
      </div>
    </div>
  );
}
