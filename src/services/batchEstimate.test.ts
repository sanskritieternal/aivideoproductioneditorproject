import test from 'node:test';
import assert from 'node:assert/strict';

import { listedBatchCost, listedPricePerItem, checkDisk, describeEstimate, estimateBatch, formatBytes, formatSeconds, pricePerItem, recordItemSeconds, recordedItemSeconds, setPricePerItem, DISK_MARGIN_BYTES } from './batchEstimate.ts';
import type { EstimateStore } from './batchEstimate.ts';

const memory = (): EstimateStore => {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); } };
};

test('without any past run the time is a guess from the kind of work', () => {
  const estimate = estimateBatch({ page: 'filming', kind: 'video', items: 10, store: memory() });
  assert.equal(estimate.seconds, 2160);
  assert.equal(estimate.secondsIsGuess, true);
  assert.equal(estimate.cost, null);
  assert.equal(estimate.bytes, 120_000_000);
});

test('measured time replaces the guess and moves toward new runs', () => {
  const store = memory();
  recordItemSeconds('filming', 300, store);
  assert.equal(recordedItemSeconds('filming', store), 300);
  recordItemSeconds('filming', 150, store);
  assert.equal(recordedItemSeconds('filming', store), 250);
  const estimate = estimateBatch({ page: 'filming', kind: 'video', items: 4, parallel: 2, store });
  assert.equal(estimate.seconds, 500);
  assert.equal(estimate.secondsIsGuess, false);
});

test('a price makes a cost; no price means no cost', () => {
  const store = memory();
  assert.equal(pricePerItem('VEO Studio', store), null);
  setPricePerItem('VEO Studio', 1.5, store);
  assert.equal(pricePerItem('veo studio', store), 1.5);
  assert.equal(estimateBatch({ page: 'filming', kind: 'video', items: 38, provider: 'VEO Studio', store }).cost, 57);
  setPricePerItem('VEO Studio', null, store);
  assert.equal(pricePerItem('VEO Studio', store), null);
});

test('bad numbers are not stored', () => {
  const store = memory();
  recordItemSeconds('x', -5, store);
  recordItemSeconds('x', Number.NaN, store);
  assert.equal(recordedItemSeconds('x', store), null);
});

test('the disk check says ok, tight, short or unknown', () => {
  const need = 400_000_000;
  assert.equal(checkDisk(need, 10_000_000_000).level, 'ok');
  assert.equal(checkDisk(need, need + DISK_MARGIN_BYTES + 1_000).level, 'tight');
  const short = checkDisk(need, 100_000_000);
  assert.equal(short.level, 'short');
  assert.match(short.message, /Only 100 MB is free/);
  assert.equal(checkDisk(need, null).level, 'unknown');
});

test('sizes and times read as plain words', () => {
  assert.equal(formatBytes(322_000_000), '322 MB');
  assert.equal(formatBytes(2_500_000_000), '2.5 GB');
  assert.equal(formatSeconds(30), 'under a minute');
  assert.equal(formatSeconds(7200), 'about 2 h');
  assert.equal(formatSeconds(6180), 'about 1 h 43 min');
  assert.match(describeEstimate(estimateBatch({ page: 'p', kind: 'video', items: 2, store: memory() })), /^Time: about 7 min \(a guess/);
});

test('the price list fills in a cost when the user typed no price (D-014)', () => {
  const rates = [
    { id: 'a', provider: 'gemini', kind: 'video', unitCost: 0.4, unitLabel: 'second', label: 'Veo 3.1 HQ' },
    { id: 'b', provider: 'gemini', kind: 'image', unitCost: 0.04, unitLabel: 'image', label: 'Nano Banana 3' },
  ] as Parameters<typeof listedPricePerItem>[2];
  assert.equal(listedPricePerItem('Veo 3.1 HQ', 'video', rates, 6), 2.4);
  assert.equal(listedPricePerItem('veo 3.1 hq', 'video', rates), 2);
  assert.equal(listedPricePerItem('Nano Banana 3', 'image', rates), 0.04);
  assert.equal(listedPricePerItem('Nano Banana 3', 'video', rates), null, 'the kind must match');
  assert.equal(listedPricePerItem('Some unknown model', 'image', rates), null);
  assert.equal(listedPricePerItem('', 'image', rates), null);
  assert.equal(listedPricePerItem('Veo 3.1 HQ', 'audio', rates), null);
});

test('estimateBatch: a saved price wins over the list; the list is used without one and says so', () => {
  const values = new Map<string, string>();
  const store = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  const none = estimateBatch({ page: 'x', kind: 'image', items: 3, provider: 'Nano Banana 3', store });
  assert.equal(none.costSource, 'listed');
  assert.ok(none.cost !== null && none.cost > 0);
  assert.match(describeEstimate(none), /price list/);
  setPricePerItem('Nano Banana 3', 2, store);
  const saved = estimateBatch({ page: 'x', kind: 'image', items: 3, provider: 'Nano Banana 3', store });
  assert.deepEqual([saved.cost, saved.costSource], [6, 'saved']);
  const unknown = estimateBatch({ page: 'x', kind: 'image', items: 3, provider: 'No such model 9000', store });
  assert.deepEqual([unknown.cost, unknown.costSource], [null, null]);
});

test('listedBatchCost adds up listed prices and counts the rows it cannot price (D-014, Bulk queue)', () => {
  const none = listedBatchCost([{ label: 'No such model 9000', kind: 'video', seconds: 8 }]);
  assert.deepEqual(none, { total: 0, priced: 0, unpriced: 1 });
  const mixed = listedBatchCost([
    { label: 'Nano Banana 3 (Gemini)', kind: 'image' }, { label: 'Nano Banana 3 (Gemini)', kind: 'image' }, { label: 'No such model 9000', kind: 'image' },
  ]);
  assert.equal(mixed.priced, 2);
  assert.equal(mixed.unpriced, 1);
  assert.ok(mixed.total > 0);
});

test('estimateBatch reports the price of one item behind the cost, so an estimate can be saved per shot (APP-822)', () => {
  const values = new Map<string, string>();
  const store = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  const listed = estimateBatch({ page: 'x', kind: 'image', items: 4, provider: 'Nano Banana 3', store });
  assert.ok(listed.itemPrice !== null && listed.itemPrice > 0);
  assert.equal(listed.cost, Math.round((listed.itemPrice as number) * 4 * 100) / 100);
  const unknown = estimateBatch({ page: 'x', kind: 'image', items: 4, provider: 'No such model 9000', store });
  assert.equal(unknown.itemPrice, null);
});

test('clips of different lengths are priced clip by clip, not at one assumed length (APP-933)', () => {
  const rates = [{ id: 'x', provider: 'xai', kind: 'video', unitCost: 0.5, unitLabel: 'second', label: 'Test Video (avg/sec)' }] as Parameters<typeof listedPricePerItem>[2];
  assert.equal(listedPricePerItem('Test Video', 'video', rates, 4), 2);
  assert.equal(listedPricePerItem('Test Video', 'video', rates, 8), 4);
  // estimateBatch uses the app's own price list: compare the clip-by-clip total with two single-length estimates of the same provider.
  const store = memory();
  const mixed = estimateBatch({ page: 'filming', kind: 'video', items: 2, provider: 'xAI Grok Video', itemSeconds: [4, 8], store });
  const four = estimateBatch({ page: 'filming', kind: 'video', items: 1, provider: 'xAI Grok Video', clipSeconds: 4, store });
  const eight = estimateBatch({ page: 'filming', kind: 'video', items: 1, provider: 'xAI Grok Video', clipSeconds: 8, store });
  assert.equal(mixed.costSource, 'listed');
  assert.equal(mixed.cost, Math.round(((four.cost as number) + (eight.cost as number)) * 100) / 100);
  assert.deepEqual(mixed.itemPrices, [four.cost, eight.cost]);
  assert.ok((eight.cost as number) > (four.cost as number));
});

test('a typed price per clip stays per clip, whatever the lengths (APP-933)', () => {
  const store = memory();
  setPricePerItem('xAI Grok Video', 3, store);
  const estimate = estimateBatch({ page: 'filming', kind: 'video', items: 2, provider: 'xAI Grok Video', itemSeconds: [4, 8], store });
  assert.equal(estimate.costSource, 'saved');
  assert.equal(estimate.cost, 6);
  assert.equal(estimate.itemPrices, undefined);
});

test('a model on your own endpoint has no listed price, even when its name looks like a listed one', () => {
  const saved = [{ id: 'ep-mine', label: 'My studio', baseUrl: 'https://example.invalid/v1', media: 'image', models: [{ id: 'nano-banana-3', label: 'Nano Banana 3' }] }];
  const holder = globalThis as { window?: unknown };
  const before = holder.window;
  holder.window = { localStorage: { getItem: (key: string) => (key === 'custom_endpoints_v1' ? JSON.stringify(saved) : null) } };
  try {
    assert.deepEqual(listedBatchCost([{ label: 'Nano Banana 3 (My studio)', kind: 'image' }]), { total: 0, priced: 0, unpriced: 1 });
    assert.equal(listedBatchCost([{ label: 'Nano Banana 3 (Gemini)', kind: 'image' }]).priced, 1);
    assert.equal(listedPricePerItem('ep-mine/nano-banana-3', 'image', [{ id: 'g', provider: 'gemini', model: 'nano-banana-3', kind: 'image', unitCost: 0.04, unitLabel: 'image', label: 'Nano Banana 3' }]), null, 'the limit names the model by its id (APP-1313)');
  } finally {
    holder.window = before;
  }
});
