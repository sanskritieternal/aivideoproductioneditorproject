// Plan 108, stage 2: the series list page.
import assert from 'node:assert/strict';
import test from 'node:test';
import { archiveSeries, attachProjects, countByFilter, duplicateSeries, filterSeries, listStatus, renameSeries, seriesStats, setStatus, sortSeries, unarchiveSeries } from './listModel.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';

const NOW = '2026-12-26T10:00:00.000Z';
const make = (title: string, over = {}) => newSeries(title, over, NOW);
const sent = (stage: 'draft' | 'final') => [{ at: NOW, stage, projectPath: 'F:/x', projectName: 'x', fingerprint: 'm' }];

test('status: archived wins; the filters count and filter', () => {
  const a = make('Iron Crown'); const b = setStatus(make('Clockwork Bay'), 'paused'); const c = archiveSeries(make('Night Market'), NOW);
  assert.equal(listStatus(a), 'active'); assert.equal(listStatus(b), 'paused'); assert.equal(listStatus(c), 'archived');
  assert.equal(listStatus(setStatus(c, 'finished')), 'archived');
  const list = [a, b, c];
  assert.deepEqual(countByFilter(list), { all: 3, active: 1, paused: 1, finished: 0, archived: 1 });
  assert.deepEqual(filterSeries(list, 'paused', '').map((s) => s.title), ['Clockwork Bay']);
  assert.equal(filterSeries(list, 'all', '').length, 3);
  assert.deepEqual(unarchiveSeries(c).archivedAt, undefined);
});

test('search ignores case and accents and looks at the idea and language too', () => {
  const list = [make('Café Noir', { idea: 'a detective in Paris', language: 'en' }), make('Ramayana Stories', { language: 'hi' })];
  assert.deepEqual(filterSeries(list, 'all', 'CAFE').map((s) => s.title), ['Café Noir']);
  assert.deepEqual(filterSeries(list, 'all', 'detective').length, 1);
  assert.deepEqual(filterSeries(list, 'all', 'hi').map((s) => s.title), ['Ramayana Stories']);
  assert.equal(filterSeries(list, 'all', 'zzz').length, 0);
});

test('sort by last saved, name and number of episodes', () => {
  const big = make('B', { seasons: [newSeason(1, [newEpisode(), newEpisode(), newEpisode()])], updatedAt: '2026-12-01T00:00:00Z' });
  const small = make('A', { updatedAt: '2026-12-20T00:00:00Z' });
  assert.deepEqual(sortSeries([big, small], 'saved').map((s) => s.title), ['A', 'B']);
  assert.deepEqual(sortSeries([big, small], 'name').map((s) => s.title), ['A', 'B']);
  assert.deepEqual(sortSeries([small, big], 'episodes').map((s) => s.title), ['B', 'A']);
});

test('stats count final and finished episodes as filmed', () => {
  const series = make('S', { seasons: [newSeason(1, [newEpisode({ script: 'x', sends: sent('final') }), newEpisode({ sends: sent('draft') }), newEpisode({ finished: true }), newEpisode()])] });
  assert.deepEqual(seriesStats(series), { seasons: 1, episodes: 4, filmed: 2, percent: 50 });
  assert.equal(seriesStats(make('E')).percent, 0);
});

test('rename keeps the old name for an empty one; duplicate copies the record but no project, folder or promotion', () => {
  const series = make('Iron Crown', { folder: 'F:/Series/Iron', promotions: [{ id: 'p', episodeId: 'e', kind: 'place', name: 'Quay', summary: '', status: 'new' }], seasons: [newSeason(1, [newEpisode({ id: 'e', script: 'hello', sends: sent('final'), finished: true })])] });
  assert.equal(renameSeries(series, '  ').title, 'Iron Crown');
  assert.equal(renameSeries(series, ' Crown ').title, 'Crown');
  const copy = duplicateSeries(archiveSeries(series, NOW), NOW, () => 'new-id');
  assert.equal(copy.id, 'new-id'); assert.equal(copy.title, 'Iron Crown copy'); assert.equal(copy.archivedAt, undefined); assert.equal(copy.folder, undefined);
  assert.deepEqual(copy.promotions, []);
  assert.equal(copy.seasons[0].episodes[0].script, 'hello'); assert.deepEqual(copy.seasons[0].episodes[0].sends, []); assert.equal(copy.seasons[0].episodes[0].finished, false);
  assert.equal(series.seasons[0].episodes[0].sends.length, 1, 'the original is untouched');
});

test('attach projects: numbered into seasons, new seasons made, a project already there is skipped', () => {
  const series = make('S', { seasons: [newSeason(1, [newEpisode({ title: 'One' })])] });
  const result = attachProjects(series, [{ path: 'F:/p/a', name: 'Harbor fire', season: 1, episode: 2 }, { path: 'F:/p/b', name: 'Council', season: 3, episode: 1 }, { path: 'F:/p/a', name: 'Harbor fire', season: 1, episode: 5 }], NOW);
  assert.equal(result.added, 2); assert.equal(result.skipped.length, 1);
  assert.deepEqual(result.series.seasons.map((s) => s.episodes.length), [2, 0, 1]);
  assert.equal(result.series.seasons[0].episodes[1].title, 'Harbor fire');
  assert.equal(result.series.seasons[0].episodes[1].sends[0].projectPath, 'F:/p/a');
  assert.equal(attachProjects(result.series, [{ path: 'F:/p/b', name: 'Council', season: 3, episode: 1 }], NOW).added, 0);
});
