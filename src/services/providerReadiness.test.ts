import assert from 'node:assert/strict';
import test from 'node:test';
import { KEY_CARDS } from './providerKeyCards.ts';
import { buildProviderReadiness } from './providerReadiness.ts';

test('buildProviderReadiness reports every key card and marks missing essentials', () => {
  const summary = buildProviderReadiness(() => '');
  assert.equal(summary.total, KEY_CARDS.length);
  assert.equal(summary.configuredCount, 0);
  assert.equal(summary.missingCount, KEY_CARDS.length);
  assert.equal(summary.essentialsReady, false);
  assert.deepEqual(
    summary.essentialMissing.map((item) => item.id).sort(),
    ['elevenlabs', 'fal', 'google', 'replicate'],
  );
});

test('buildProviderReadiness flips essentialsReady when all essential keys are present', () => {
  const keys: Record<string, string> = {
    gemini_api_key: '   test-gemini   ',
    fal_api_key: 'test-fal',
    replicate_api_key: 'test-rep',
    elevenlabs_api_key: 'test-el',
    brave_search_api_key: 'test-brave',
  };
  const summary = buildProviderReadiness((storageKey) => keys[storageKey] ?? null);
  assert.equal(summary.essentialsReady, true);
  assert.equal(summary.essentialMissing.length, 0);
  assert.equal(summary.configuredCount, 5);
  assert.equal(summary.items.find((i) => i.id === 'google')?.hasLiveKeyCheck, true);
  assert.equal(summary.items.find((i) => i.id === 'brave')?.registryStatus, 'external');
});

test('buildProviderReadiness treats whitespace-only keys as missing', () => {
  const summary = buildProviderReadiness((storageKey) => (storageKey === 'gemini_api_key' ? '   \t\n  ' : null));
  assert.equal(summary.configuredCount, 0);
  assert.equal(summary.items.find((i) => i.id === 'google')?.state, 'missing');
});
