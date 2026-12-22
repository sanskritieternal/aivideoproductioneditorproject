import assert from 'node:assert/strict';
import test from 'node:test';
import { priceChip, priceText, UNKNOWN_PRICE } from './priceLine.ts';

test('a known model shows the provider price for the units, or per unit when the length is not known yet', () => {
  assert.equal(priceText({ provider: 'fal', kind: 'video', model: 'fal-ai/creatify/aurora', units: 10 }), 'Cost: about $1.40 for 10 s');
  assert.equal(priceText({ provider: 'fal', kind: 'video', model: 'fal-ai/creatify/aurora' }), 'Cost: $0.14 a second');
  assert.equal(priceText({ provider: 'elevenlabs', kind: 'audio', units: 0 }), 'Cost: $0.12 a minute');
  assert.equal(priceChip({ provider: 'elevenlabs', kind: 'audio', units: 1 }), 'about $0.12 for 1 minute');
  assert.equal(priceChip({ provider: 'elevenlabs', kind: 'audio', units: 0.5 }), 'about $0.06 for 30 s', 'part of a minute is said in seconds');
  assert.equal(priceChip({ label: 'My own server', kind: 'image' }), 'not in the price list');
  assert.equal(priceText({ provider: 'replicate', kind: 'audio', model: 'google/lyria-2', units: 1 }), 'Cost: about $0.03 for 1 clip');
  assert.equal(priceText({ provider: 'replicate', kind: 'image', model: 'aiunivers/openpose', units: 1 }), 'Cost: less than $0.01 for 1 image');
});

test('a model the list does not know never borrows the price of another one', () => {
  assert.equal(priceText({ provider: 'fal', kind: 'video', model: 'fal-ai/brand-new', units: 5 }), UNKNOWN_PRICE);
  assert.equal(priceText({ label: 'My own server', kind: 'image' }), UNKNOWN_PRICE);
});

test('the name on a page finds the price: a picture each, a video by its length', () => {
  assert.match(priceText({ label: 'Nano Banana 3', kind: 'image' }), /^Cost: about \$0\.03 a picture$/);
  assert.match(priceText({ label: 'Gemini Omni Flash', kind: 'video', seconds: 10 }), /^Cost: about \$0\.7\d for 10 s$/);
  assert.equal(priceText({ free: 'Runs on this computer: no cost' }), 'Runs on this computer: no cost');
});
