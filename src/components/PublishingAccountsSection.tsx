import React, { useCallback, useEffect, useState } from 'react';
import { accountLine, accountState, looksLikeGoogleClientId, publishAccountsAvailable, type PublishAccountStatus } from '../services/publishAccounts';

type Bridge = NonNullable<NonNullable<typeof window.electron>['publishAccounts']>;

const bridge = (): Bridge | null => (typeof window !== 'undefined' && window.electron?.publishAccounts) || null;

/** Platforms that only take a post, with no public API: listed so the owner knows, with no sign-in. */
const EXPORT_ONLY = ['Snapchat', 'WhatsApp', 'WeChat', 'Bilibili', 'Rumble'];

type Busy = 'save' | 'connect' | 'disconnect' | null;

const PlatformCard: React.FC<{ status: PublishAccountStatus; onChanged: (next: PublishAccountStatus) => void }> = ({ status, onChanged }) => {
  const [clientId, setClientId] = useState('');
  const [secret, setSecret] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState('');
  const state = accountState(status);
  const isToken = status.kind === 'token';
  const isAppSignIn = status.kind === 'client-credentials';
  const isYouTube = status.platform === 'youtube';

  const run = async (kind: Exclude<Busy, null>, action: () => Promise<PublishAccountStatus>, failure: string) => {
    setError('');
    setBusy(kind);
    try {
      onChanged(await action());
    } catch (err) {
      setError(err instanceof Error ? err.message : failure);
    } finally {
      setBusy(null);
    }
  };

  const api = () => bridge();

  const save = () => {
    if (isYouTube && clientId.trim() && !looksLikeGoogleClientId(clientId)) {
      setError('That does not look like a Google client ID. It ends in .apps.googleusercontent.com.');
      return;
    }
    if (!clientId.trim() && !secret.trim()) {
      setError(`Paste the ${status.idLabel.toLowerCase()}${status.needsSecret ? ' or the client secret' : ''} first.`);
      return;
    }
    const a = api();
    if (!a) return;
    void run('save', async () => {
      const next = await a.setCredentials({ platform: status.platform, clientId: clientId.trim() || undefined, clientSecret: secret.trim() || undefined });
      setClientId('');
      setSecret('');
      return next;
    }, 'The details could not be saved.');
  };

  const connect = () => {
    const a = api();
    if (!a) return;
    void run('connect', () => a.connect(isToken ? { platform: status.platform, token: token.trim() } : { platform: status.platform }), 'The sign-in did not finish.');
  };

  const disconnect = () => {
    const a = api();
    if (!a) return;
    void run('disconnect', () => a.disconnect({ platform: status.platform }), 'The account could not be removed.');
  };

  return (
    <div className="pk-card" data-publish-account={status.platform}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-fg">{status.name}</h4>
          <p className="text-xs text-fg-muted">{accountLine(status)}</p>
        </div>
        <span className="text-xs text-fg-subtle">{state}</span>
      </div>

      {state !== 'connected' && !isToken && status.redirectUris && status.redirectUris.length > 0 && (
        <p className="text-xs text-fg-subtle" style={{ marginTop: 8 }} data-redirect-uris={status.platform}>
          Register {status.redirectUris.length > 1 ? 'these redirect addresses' : 'this redirect address'} in the {status.name} developer app: {status.redirectUris.join('  ')}
        </p>
      )}

      {state !== 'connected' && isAppSignIn && (
        <p className="text-xs text-fg-subtle" style={{ marginTop: 8 }}>
          {status.name} connects as this app, not as a personal account: no browser window opens.
        </p>
      )}

      {state !== 'connected' && !isToken && (
        <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 8 }}>
          <input
            type="text"
            className="app-input"
            aria-label={`${status.name} ${status.idLabel.toLowerCase()}`}
            placeholder={status.clientIdSet ? `${status.idLabel} saved (paste a new one to replace it)` : `${status.idLabel}${status.idHint ? ` (${status.idHint})` : ''}`}
            value={clientId}
            spellCheck={false}
            onChange={(event) => setClientId(event.target.value)}
          />
          {(status.needsSecret || status.optionalSecret) && (
            <input
              type="password"
              className="app-input"
              aria-label={`${status.name} client secret`}
              placeholder={status.secretSet ? 'Client secret saved (paste a new one to replace it)' : status.optionalSecret ? 'Client secret (only if the sign-in is refused without it)' : 'Client secret'}
              value={secret}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setSecret(event.target.value)}
            />
          )}
          <button type="button" className="app-button app-secondary" disabled={busy !== null || (!clientId.trim() && !secret.trim())} onClick={save}>
            {busy === 'save' ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="app-button app-secondary" disabled={busy !== null || !status.clientIdSet || (status.needsSecret && !status.secretSet)} onClick={connect}>
            {busy === 'connect' ? (isAppSignIn ? 'Connecting…' : 'Waiting for the browser…') : 'Connect'}
          </button>
        </div>
      )}

      {state !== 'connected' && isToken && (
        <div className="flex flex-wrap items-center gap-2" style={{ marginTop: 8 }}>
          <input
            type="password"
            className="app-input"
            aria-label={`${status.name} ${status.idLabel.toLowerCase()}`}
            placeholder={status.idLabel}
            value={token}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setToken(event.target.value)}
          />
          <button type="button" className="app-button app-secondary" disabled={busy !== null || !token.trim()} onClick={connect}>
            {busy === 'connect' ? 'Checking…' : 'Connect'}
          </button>
        </div>
      )}

      {state === 'connected' && (
        <div style={{ marginTop: 8 }}>
          <button type="button" className="app-button app-secondary" disabled={busy !== null} onClick={disconnect}>
            {busy === 'disconnect' ? 'Removing…' : 'Disconnect'}
          </button>
        </div>
      )}

      {error && <div className="pk-alert pk-alert--danger" role="alert" style={{ marginTop: 8 }}>{error}</div>}
    </div>
  );
};

/** Settings → Publishing accounts (plan 51, O-40). Every platform with a public API has a card; export-only platforms are listed below. */
export const PublishingAccountsSection: React.FC = () => {
  const [statuses, setStatuses] = useState<PublishAccountStatus[] | null>(null);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    const api = bridge();
    if (!api) { setStatuses([]); return; }
    try {
      setStatuses(await api.status());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'The accounts could not be read.');
      setStatuses([]);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const changed = (next: PublishAccountStatus) => {
    setStatuses((current) => (current || []).map((entry) => (entry.platform === next.platform ? next : entry)));
  };

  if (!publishAccountsAvailable()) {
    return <p className="pk-hint">Publishing accounts need the desktop app.</p>;
  }

  const ordered = (statuses || []).slice().sort((a, b) => (a.platform === 'youtube' ? -1 : b.platform === 'youtube' ? 1 : a.name.localeCompare(b.name)));

  return (
    <div className="pk-stack" data-publishing-accounts>
      <div className="settings__head">
        <h3>Publishing accounts</h3>
        <p className="pk-hint">Sign in to the platforms you publish to. Videos can be uploaded to YouTube as private, from Distribution or a project's Publishing step; you confirm each one. For the other platforms nothing is posted from the app yet. Each platform needs its own developer app, whose ID (and secret, where it asks for one) you paste here. Connect opens the platform in your browser and comes back to this computer. Secrets and tokens are kept encrypted by your operating system and are never shown.</p>
      </div>
      {loadError && <div className="pk-alert pk-alert--danger">{loadError}</div>}
      {statuses === null && <p className="pk-hint">Reading the accounts…</p>}
      {ordered.map((status) => <PlatformCard key={status.platform} status={status} onChanged={changed} />)}
      <div className="pk-card">
        <p className="text-xs text-fg-muted">Export only, no sign-in (the app writes the package, you upload it): {EXPORT_ONLY.join(', ')}.</p>
      </div>
    </div>
  );
};

export default PublishingAccountsSection;
