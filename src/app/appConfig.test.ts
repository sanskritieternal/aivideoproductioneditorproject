import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_AUTOSAVE_SETTINGS,
  buildCostEstimate,
  clampAutosaveMs,
  clampRatio,
  estimatePromptTokens,
  normalizeAutosaveSettings,
} from './appConfig.ts';

test('normalizeAutosaveSettings clamps out-of-range values and keeps defaults', () => {
  assert.deepEqual(normalizeAutosaveSettings(null), DEFAULT_AUTOSAVE_SETTINGS);
  assert.deepEqual(
    normalizeAutosaveSettings({ enabled: false, debounceMs: 50, minIntervalMs: 9999999, recoverOnCrash: false }),
    { enabled: false, debounceMs: 3000, minIntervalMs: 900000, recoverOnCrash: false },
  );
  assert.equal(clampAutosaveMs(Number.NaN, 100, 500, 250), 250);
});

test('estimatePromptTokens and buildCostEstimate report severity and multiplier detail', () => {
  assert.equal(estimatePromptTokens('   '), 0);
  assert.equal(estimatePromptTokens('12345678'), 2);
  const low = buildCostEstimate('short prompt', 100, 1);
  assert.equal(low.severity, 'low');
  assert.equal(low.detail, undefined);
  const high = buildCostEstimate('x'.repeat(200), 100, 2);
  assert.equal(high.severity, 'high');
  assert.match(high.detail || '', /2\.0x → 100 tokens/);
});

test('clampRatio keeps values inside [0, 1]', () => {
  assert.equal(clampRatio(-0.5), 0);
  assert.equal(clampRatio(0.42), 0.42);
  assert.equal(clampRatio(1.9), 1);
});
