// Plan 108, season run: the shot list of an episode.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ShotPrompt } from '../types';
import { makeShotList, shotInput } from './episodeShots.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';

const NOW = '2026-12-27T10:00:00.000Z';
const series = () => newSeries('S', { setup: { filmLook: 'Cold realism', format: '16:9' }, seasons: [newSeason(1, [newEpisode({ id: 'a', title: 'A', script: '=== PART: One ===\nINT. GATE - DAY\nMaren waits.' }), newEpisode({ id: 'b' })])] }, NOW);
const shot = (n: number): ShotPrompt => ({ shot: n, prompt: `p${n}`, description: '', characters: [], environment: '' });

test('the input has no part markers, the series style and its picture shape', () => {
  const input = shotInput(series(), 'a', NOW);
  assert.doesNotMatch(input.script, /PART/); assert.match(input.script, /Maren waits/);
  assert.equal(input.style, 'Cold realism'); assert.equal(input.aspectRatio, '16:9');
  assert.match(input.guidelines, /Episode 1/);
  assert.throws(() => shotInput(series(), 'b', NOW), /no script/);
  assert.throws(() => shotInput(series(), 'zz', NOW), /not in the series/);
});

test('the shots come back numbered from 1; an empty answer is an error', async () => {
  const seen: string[] = [];
  const list = await makeShotList(series(), 'a', async (script, _g, style, aspect) => { seen.push(`${style}|${aspect}`); return [shot(7), shot(7), shot(3)]; }, NOW);
  assert.deepEqual(list.map((s) => s.shot), [1, 2, 3]); assert.deepEqual(seen, ['Cold realism|16:9']);
  await assert.rejects(makeShotList(series(), 'a', async () => [], NOW), /no shots/);
});
