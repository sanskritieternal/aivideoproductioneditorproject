// Plan 108 follow-up: the cost of episode projects that are not open, and the cost of a season run step.
import assert from 'node:assert/strict';
import test from 'node:test';
import { costBetween, costReading, expandGroups, readingNote, runStepCost, type UsageGroup } from './usageReading.ts';
import { readEpisodes, withReadings } from './progressRead.ts';
import { episodeCost, seriesCost } from './publish.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';
import type { CostRate } from '../types.ts';

const rate = (unitCost: number): CostRate => ({ id: 'r', provider: 'gemini', model: 'm1', kind: 'image', unitCost, unitLabel: 'image' });
const group = (over: Partial<UsageGroup> = {}): UsageGroup => ({ provider: 'gemini', model: 'm1', kind: 'image', unitLabel: 'image', units: 10, count: 10, ...over });

test('a ledger is priced with the project rates; a line with no rate makes the total "at least"', () => {
  const priced = costReading({ usageGroups: [group()], costRates: [rate(0.04)] }, 'now');
  assert.deepEqual(priced, { at: 'now', total: 0.4 });
  const partial = costReading({ usageGroups: [group(), group({ model: 'unknown-model', provider: 'nobody', kind: 'video', unitLabel: 'second', units: 5, count: 1 })], costRates: [rate(0.04)] }, 'now');
  assert.equal(partial?.total, 0.4);
  assert.equal(partial?.partial, true);
  assert.equal(partial?.unpriced, 1);
});

test('failed attempts are counted as unpriced, not as zero cost and not dropped', () => {
  const entries = expandGroups([group({ outcome: 'failed', units: 0, count: 3 })]);
  assert.equal(entries.length, 3);
  const reading = costReading({ usageGroups: [group({ units: 2, count: 2 }), group({ outcome: 'failed', units: 0, count: 3 })], costRates: [rate(0.5)] }, 'now');
  assert.equal(reading?.total, 1);
  assert.equal(reading?.unpriced, 3);
});

test('no ledger sent gives no reading; an empty ledger is a real zero; the default rates are the fallback', () => {
  assert.equal(costReading(null, 'now'), null);
  assert.equal(costReading({}, 'now'), null);
  assert.deepEqual(costReading({ usageGroups: [], costRates: null }, 'now'), { at: 'now', total: 0 });
});

test('costBetween and runStepCost use the difference and fall back with a plain note', () => {
  const before = { at: 'a', total: 1.5 };
  const after = { at: 'b', total: 4, partial: true, unpriced: 1 };
  assert.deepEqual(costBetween(before, after), { amount: 2.5, partial: true });
  assert.equal(costBetween(null, after), null);
  assert.equal(costBetween(after, before), null, 'a ledger that went down is not a cost');
  const read = runStepCost(before, after, 20);
  assert.equal(read.cost, 2.5);
  assert.equal(read.source, 'read');
  assert.match(read.note, /at least/);
  const unreadable = runStepCost(null, after, 20);
  assert.equal(unreadable.cost, 20);
  assert.equal(unreadable.source, 'planned');
  assert.match(unreadable.note, /could not be read/);
  const unchanged = runStepCost(before, { at: 'c', total: 1.5 }, 20);
  assert.equal(unchanged.cost, 20);
  assert.match(unchanged.note, /did not change/);
});

test('readings put a cost on the episode and keep an earlier cost when the project sent none', async () => {
  const sent = (path: string) => [{ at: 'x', stage: 'draft' as const, projectPath: path, projectName: 'p', fingerprint: '' }];
  const a = newEpisode({ id: 'a', sends: sent('F:/a') });
  const b = newEpisode({ id: 'b', sends: sent('F:/b'), cost: { at: 'old', total: 9 } });
  const series = newSeries('S', { seasons: [newSeason(1, [a, b])] }, '2026-12-26T00:00:00Z');
  const read = async (path: string) => ({ shotsTotal: 1, shotsFramed: 0, shotsFilmed: 0, referencesTotal: 0, referencesWithImage: 0, ...(path.endsWith('a') ? { usageGroups: [group({ units: 5, count: 5 })], costRates: [rate(0.1)] } : {}) });
  const readings = await readEpisodes([a, b], read, '2026-12-26T10:00:00Z');
  const next = withReadings(series, readings);
  assert.deepEqual(next.seasons[0].episodes[0].cost, { at: '2026-12-26T10:00:00Z', total: 0.5 });
  assert.deepEqual(next.seasons[0].episodes[1].cost, { at: 'old', total: 9 });
  assert.ok(next.seasons[0].episodes[0].progress);
});

test('saved partial readings give "at least" totals per episode and per series', () => {
  const a = newEpisode({ id: 'a', cost: { at: '2026-12-26T10:00:00Z', total: 3, partial: true, unpriced: 2 } });
  const b = newEpisode({ id: 'b', cost: { at: '2026-12-26T10:00:00Z', total: 2 } });
  const series = newSeries('S', { seasons: [newSeason(1, [a, b])] }, '2026-12-26T00:00:00Z');
  assert.deepEqual(episodeCost(series, 'a', []), { total: 3, partial: true, lines: 0 });
  assert.deepEqual(episodeCost(series, 'b', []), { total: 2, partial: false, lines: 0 });
  assert.deepEqual(seriesCost(series, []), { total: 5, partial: true, lines: 0 });
  assert.match(readingNote(a.cost!), /at least/);
  assert.match(readingNote(b.cost!), /^Read from its project on 2026-12-26$/);
});

test('calls with no known price (a plan such as VEO Studio) are named as such and counted at the planning number', () => {
  const counted = runStepCost({ at: 'a', total: 1, partial: true, unpriced: 1 }, { at: 'b', total: 1, partial: true, unpriced: 4 }, 12);
  assert.equal(counted.source, 'planned');
  assert.equal(counted.cost, 12);
  assert.match(counted.note, /3 calls with no known price/);
});
