// The screen's side of the publishing accounts (plan 51, O-40). The sign-in and the tokens are in the main process
// (electron/publish-accounts.js); this file only reads status and asks for the actions. Pure helpers are exported for the tests.
import { formatDay } from '../utils/formatDay.ts';

export type PublishAccountStatus = {
  platform: string;
  name: string;
  kind: 'oauth' | 'token' | 'client-credentials' | null;
  idLabel: string;
  idHint: string;
  supported: boolean;
  needsSecret: boolean;
  /** The secret may be pasted, but the sign-in is tried without it (YouTube). */
  optionalSecret?: boolean;
  clientIdSet: boolean;
  secretSet: boolean;
  connected: boolean;
  connectedAt: string | null;
  channelTitle: string;
  /** The redirect addresses to register in the platform's developer app. */
  redirectUris?: string[];
};

export type AccountState = 'needs client ID' | 'needs secret' | 'needs token' | 'ready to connect' | 'connected';

/** Where a platform's sign-in stands, from what the main process reports. */
export const accountState = (status: PublishAccountStatus): AccountState => {
  if (status.connected) return 'connected';
  if (status.kind === 'token') return 'needs token';
  if (!status.clientIdSet) return 'needs client ID';
  if (status.needsSecret && !status.secretSet) return 'needs secret';
  return 'ready to connect';
};

export const accountLine = (status: PublishAccountStatus): string => {
  switch (accountState(status)) {
    case 'needs client ID': return 'Paste the client ID, then save.';
    case 'needs secret': return 'Client ID saved. Paste the client secret, then save.';
    case 'needs token': return 'Paste the bot token, then connect. It is checked with Telegram first.';
    case 'ready to connect': return 'Saved. Connect to sign in.';
    case 'connected': {
      const who = status.channelTitle ? `Connected as ${status.channelTitle}` : 'Connected';
      return status.connectedAt ? `${who} since ${formatDay(status.connectedAt)}.` : `${who}.`;
    }
  }
};

/** A Google client ID: a number and a name ending in ".apps.googleusercontent.com". */
export const looksLikeGoogleClientId = (value: string): boolean => /^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(value.trim());

export const publishAccountsAvailable = (): boolean =>
  Boolean((globalThis as { window?: { electron?: { publishAccounts?: unknown } } }).window?.electron?.publishAccounts);
