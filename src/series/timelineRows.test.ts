// Plan 108, stage 2: the timeline rows, the window and the states.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newEpisode, newSeason, newSeries } from './series.ts';
import { episodeNumbers, factsLabel, fidelityLabel, flattenTimeline, inStoryOrder, stepStates, windowRows } from './timelineRows.ts';

const make = (seasons: number, per: number) => newSeries('Long', { seasons: Array.from({ length: seasons }, (_, s) => newSeason(s + 1, Array.from({ length: per }, (_, e) => newEpisode({ id: `e${s}-${e}`, title: `T${s}-${e}` })))) }, '2026-12-26T00:00:00Z');

test('collapsed seasons are one row each, an open season lists its episodes with series-wide numbers', () => {
  const series = make(3, 4);
  assert.equal(flattenTimeline(series, new Set()).length, 3);
  const rows = flattenTimeline(series, new Set([series.seasons[1].id]));
  assert.equal(rows.length, 3 + 4);
  const episodes = rows.filter((row) => row.kind === 'episode');
  assert.deepEqual(episodes.map((row) => row.kind === 'episode' && row.number), [5, 6, 7, 8]);
  const header = rows[1];
  assert.ok(header.kind === 'season' && header.from === 5 && header.to === 8 && header.open);
  assert.equal(episodeNumbers(series), 12);
});

test('story order moves a flashback to where it happens; episodes without a story time keep their place', () => {
  const season = newSeason(1, [newEpisode({ id: 'a' }), newEpisode({ id: 'b', storyTime: { label: '20 years before', order: -20 } }), newEpisode({ id: 'c' })]);
  assert.deepEqual(inStoryOrder(season.episodes).map((e) => e.id), ['b', 'a', 'c']);
  assert.deepEqual(inStoryOrder([newEpisode({ id: 'x' }), newEpisode({ id: 'y' })]).map((e) => e.id), ['x', 'y']);
  const series = newSeries('S', { seasons: [season] }, '2026-12-26T00:00:00Z');
  const story = flattenTimeline(series, new Set([season.id]), 'story').filter((r) => r.kind === 'episode').map((r) => r.kind === 'episode' && r.episode.id);
  assert.deepEqual(story, ['b', 'a', 'c']);
  const numbers = flattenTimeline(series, new Set([season.id]), 'story').filter((r) => r.kind === 'episode').map((r) => r.kind === 'episode' && r.number);
  assert.deepEqual(numbers, [2, 1, 3], 'the release number stays with the episode');
});

test('1,000 episodes: only a window of rows is asked for', () => {
  const series = make(100, 10);
  const rows = flattenTimeline(series, new Set(series.seasons.map((s) => s.id)));
  assert.equal(rows.length, 1100);
  const window = windowRows(rows.length, 340, 430);
  assert.ok(window.to - window.from < 30);
  assert.deepEqual(windowRows(10, 0, 430), { from: 0, to: 10 });
  assert.equal(windowRows(1100, 1e9, 430).to, 1100);
});

test('step states: a stored reading wins; without one the series shows what it knows', () => {
  const none = stepStates(newEpisode());
  assert.ok(Object.values(none).every((state) => state === 'none'));
  const scripted = stepStates(newEpisode({ script: 'x' }));
  assert.equal(scripted.script, 'done');
  const read = stepStates(newEpisode({ progress: { at: 'now', steps: { setup: 'done', script: 'done', world: 'done', concept: 'unknown', storyboard: 'unknown', filming: 'unknown', review: 'unknown', marketing: 'unknown', publishing: 'unknown' } } }));
  assert.equal(read.concept, 'unknown');
});

test('labels for story so far and fidelity', () => {
  assert.equal(factsLabel(newEpisode()).text, '-');
  assert.equal(factsLabel(newEpisode({ after: { at: 'n', by: 'rules', facts: [{ id: 'f', subject: { label: 'M' }, kind: 'status', text: 't' }], endLooks: [], checked: false } })).tone, 'warn');
  assert.equal(factsLabel(newEpisode({ after: { at: 'n', by: 'rules', facts: [], endLooks: [], checked: true } })).text, 'confirmed');
  assert.equal(fidelityLabel(newEpisode({ fidelity: { at: 'n', model: 'm', scenes: [], total: 75 } })), '75%');
  assert.equal(fidelityLabel(newEpisode()), '-');
});
