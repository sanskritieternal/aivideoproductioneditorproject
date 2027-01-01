/**
 * Pure Provider Readiness summary built on top of KEY_CARDS, BUILTIN_PROVIDERS,
 * and apiKeyCheck.ts (PKG-05).
 *
 * Gives Settings, the Image/Video workbenches, and the Studio Agent one
 * consistent view of which providers are configured, essential & missing,
 * or support a live Test key check — without touching any network calls.
 */

import { keyCheckProviderForRow } from './apiKeyCheck.ts';
import { BUILTIN_PROVIDERS, type ModelProviderRecord } from './modelProviderRegistry.ts';
import { KEY_CARDS, type KeyCard, type KeyGroupId } from './providerKeyCards.ts';

export type ProviderKeyState = 'configured' | 'missing';

export type ProviderReadinessItem = {
  id: string;
  providerId?: string;
  storageKey: string;
  label: string;
  group: KeyGroupId;
  essential: boolean;
  state: ProviderKeyState;
  hasLiveKeyCheck: boolean;
  registryStatus: ModelProviderRecord['status'] | 'external';
};

export type ProviderReadinessSummary = {
  total: number;
  configuredCount: number;
  missingCount: number;
  essentialMissing: ProviderReadinessItem[];
  configured: ProviderReadinessItem[];
  missing: ProviderReadinessItem[];
  items: ProviderReadinessItem[];
  /** True when every essential provider has a non-empty key saved. */
  essentialsReady: boolean;
};

/** Computes readiness purely from a key lookup function so it works in Node, tests, and React. */
export function buildProviderReadiness(
  readKey: (storageKey: string) => string | null | undefined,
  cards: readonly KeyCard[] = KEY_CARDS,
  providers: readonly ModelProviderRecord[] = BUILTIN_PROVIDERS,
): ProviderReadinessSummary {
  const providerById = new Map(providers.map((p) => [p.id, p]));
  const items: ProviderReadinessItem[] = cards.map((card) => {
    const raw = readKey(card.storageKey);
    const state: ProviderKeyState = typeof raw === 'string' && raw.trim().length > 0 ? 'configured' : 'missing';
    const record = card.providerId ? providerById.get(card.providerId) : undefined;
    return {
      id: card.id,
      providerId: card.providerId,
      storageKey: card.storageKey,
      label: card.label,
      group: card.group,
      essential: Boolean(card.essential),
      state,
      hasLiveKeyCheck: Boolean(keyCheckProviderForRow(card.id)),
      registryStatus: record ? record.status : 'external',
    };
  });

  const configured = items.filter((item) => item.state === 'configured');
  const missing = items.filter((item) => item.state === 'missing');
  const essentialMissing = missing.filter((item) => item.essential);

  return {
    total: items.length,
    configuredCount: configured.length,
    missingCount: missing.length,
    essentialMissing,
    configured,
    missing,
    items,
    essentialsReady: essentialMissing.length === 0,
  };
}

/** Browser helper reading directly from localStorage (returns all missing when unavailable). */
export function getLocalProviderReadiness(): ProviderReadinessSummary {
  return buildProviderReadiness((storageKey) => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  });
}
