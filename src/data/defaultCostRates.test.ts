import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { DEFAULT_MODEL_RATES, mergeSavedRates, withMargin } from './defaultCostRates.ts';

// Audit D-015: the app and the hosted server each keep a price table. Where both list the same model they must agree,
// so a price changed in one place cannot drift from the other unnoticed.
const require = createRequire(import.meta.url);
const server = require('../../server/byok/pricing.js') as { PROFIT_MARGIN_MULTIPLIER: number; MODEL_PROVIDER_RATES: Record<string, { unitCost: number }> };

test('the app and the server use the same billing margin', () => {
  assert.equal(server.PROFIT_MARGIN_MULTIPLIER, 1.02);
  assert.equal(withMargin(1), 1.02);
});

test('where the app and the server both price a model, the provider price is the same (D-015)', () => {
  let compared = 0;
  const differences: string[] = [];
  for (const rate of DEFAULT_MODEL_RATES) {
    if (!rate.model) continue;
    const entry = server.MODEL_PROVIDER_RATES[`${rate.provider}:${rate.model}:${rate.kind}`];
    if (!entry) continue;
    compared += 1;
    if (Math.abs(withMargin(entry.unitCost) - rate.unitCost) > 0.00001) differences.push(`${rate.provider}:${rate.model}:${rate.kind} app ${rate.unitCost} vs server ${withMargin(entry.unitCost)}`);
  }
  assert.ok(compared >= 5, `only ${compared} models are priced in both places`);
  assert.deepEqual(differences, []);
});

test('every default rate has its own id, so the rate list has no repeated keys (LTX 2.5 Pro text and picture paths both end in pro)', () => {
  const seen = new Map<string, string>();
  for (const rate of DEFAULT_MODEL_RATES) {
    assert.equal(seen.has(rate.id), false, `${rate.id} is used by ${seen.get(rate.id)} and ${rate.model}`);
    seen.set(rate.id, String(rate.model));
  }
  assert.ok(seen.has('fal-catalog-ltx-2.5-pro-fal-pro'), 'the first path keeps the id it always had');
  assert.ok(seen.has('fal-catalog-ltx-2.5-pro-fal-image-to-video-pro'));
});

test('an older project gets new models and new prices, and keeps a price the user typed', () => {
  const flash = DEFAULT_MODEL_RATES.find((rate) => rate.id === 'gemini-flash-image')!;
  const speech = DEFAULT_MODEL_RATES.find((rate) => rate.id === 'gemini-tts')!;
  const own = { ...flash, id: 'my-rate', model: 'mine', unitCost: 9 };
  const merged = mergeSavedRates([{ ...flash, model: 'gemini-3.1-flash-image-preview', unitCost: withMargin(0.039) }, { ...speech, model: 'gemini-2.5-flash-preview-tts', unitCost: 7 }, own], DEFAULT_MODEL_RATES);
  assert.deepEqual(merged.find((rate) => rate.id === flash.id), flash);
  assert.deepEqual([merged.find((rate) => rate.id === speech.id)?.unitCost, merged.find((rate) => rate.id === speech.id)?.model], [7, speech.model]);
  assert.ok(merged.includes(own));
  assert.ok(merged.some((rate) => rate.id === 'fal-h3-lip-sync'));
  assert.equal(new Set(merged.map((rate) => rate.id)).size, merged.length);
  assert.equal(mergeSavedRates([], DEFAULT_MODEL_RATES), DEFAULT_MODEL_RATES);
});
