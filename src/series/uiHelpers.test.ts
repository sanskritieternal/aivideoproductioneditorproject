import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_CHOREOGRAPHY_STATE } from '../choreography/types.ts';
import type { SetDesignState } from '../types';
import { costReport, ledgerFromUsage } from './costLedger.ts';
import { addCastStage, patchCastStage, removeCastStage, setFlashback, setStoryTime, startLabel, startPatch, startValue } from './castTimeOps.ts';
import { attachStage } from './placeStage.ts';
import { draftFor } from './publishDraft.ts';
import { addressOf, recapShots, shotKey, stripWidths } from './recapUi.ts';
import { packagingPlan } from './packaging.ts';
import { newMember, newSeries } from './series.ts';
import { applyStagesToProject, stagesUsedBy } from './stageGlue.ts';
import { sceneFromText, sizeLine, sizeText } from './stageUi.ts';
import type { Series, SeriesEpisode } from './types.ts';

const episode = (id: string, title: string, over: Partial<SeriesEpisode> = {}): SeriesEpisode => ({ id, title, goal: `${title} goal`, hook: '', turn: '', payoff: '', cliffhanger: '', openSecrets: [], source: '', script: '', looks: [], sends: [], ...over });
const base = (): Series => {
  const series = newSeries('Hall');
  series.worldbook.mapRegions = [{ id: 'r1', name: 'Great Hall' } as never, { id: 'r2', name: 'Gate' } as never];
  series.seasons[0].episodes = [episode('e1', 'Start'), episode('e2', 'Gate', { uses: { regions: ['r1', 'r2'], factions: [], environments: [], glossary: [] } }), episode('e3', 'End')];
  return series;
};
const scene = (names: string[]): SetDesignState => ({ assets: names.map((name, at) => ({ id: `a${at}`, name, kind: 'primitive' }) as never), lights: [], grid: {} as never, camera: {} as never });

test('stagesUsedBy lists only used places that carry a stage', () => {
  let series = attachStage(base(), 'r1', { scene: scene(['table']) });
  series = attachStage(series, 'r2', { scene: scene(['gate']), scores: [{ id: 's', name: 'Push', text: 'shot a' }] });
  assert.deepEqual(stagesUsedBy(series, series.seasons[0].episodes[1]).map((item) => item.entryId), ['r1', 'r2']);
  assert.deepEqual(stagesUsedBy(series, series.seasons[0].episodes[0]), []);
});

test('applyStagesToProject puts the first scene in, keeps it from the next place, and never overwrites the owner scene', () => {
  let series = attachStage(base(), 'r1', { scene: scene(['table']), scores: [{ id: 's1', name: 'Hall blocking', text: 'shot hall' }] });
  series = attachStage(series, 'r2', { scene: scene(['gate']), scores: [{ id: 's2', name: 'Gate blocking', text: 'shot gate' }] });
  const used = series.seasons[0].episodes[1];
  const result = applyStagesToProject(series, used, { setDesign: null, choreography: EMPTY_CHOREOGRAPHY_STATE });
  assert.equal((result.project.setDesign?.assets[0] as { name: string }).name, 'table');
  assert.equal(result.alternatives.length, 1);
  assert.equal(result.alternatives[0].name, 'Gate (series)');
  assert.equal(result.scoresAdded.length, 2);
  assert.deepEqual(result.stageIds, ['r1', 'r2']);
  // A project with its own scene keeps it.
  const own = scene(['mine']);
  const kept = applyStagesToProject(series, used, { setDesign: own, choreography: EMPTY_CHOREOGRAPHY_STATE });
  assert.equal(kept.project.setDesign, own);
  assert.equal(kept.alternatives.length, 2);
  // No stages: nothing changes.
  const none = applyStagesToProject(base(), used, { setDesign: own, choreography: EMPTY_CHOREOGRAPHY_STATE });
  assert.equal(none.project.setDesign, own);
  assert.deepEqual(none.stageIds, []);
});

test('size text and scene files', () => {
  assert.equal(sizeText(512), '512 bytes');
  assert.equal(sizeText(2048), '2.0 KB');
  assert.equal(sizeLine(4.5 * 1024 * 1024).near, true);
  assert.equal(sizeLine(1024).near, false);
  assert.deepEqual(sceneFromText('{"assets":[]}'), { assets: [] });
  assert.deepEqual(sceneFromText('{"scene":{"assets":[1]}}'), { assets: [1] });
  assert.throws(() => sceneFromText('nope'), /not a 3D scene/);
  assert.throws(() => sceneFromText('[1]'), /not a 3D scene/);
});

test('recap shots, addresses and the strip', () => {
  const shots = [{ shot: 1, videoUrl: 'file:///a.mp4' }, { shot: 2 }, { shot: 3, shotId: 'x', videoUrl: ' ' }];
  assert.deepEqual(recapShots(shots, 'e1').map((shot) => shot.filmed), [true, false, false]);
  assert.equal(shotKey(shots[2]), 'x');
  assert.equal(addressOf('C:\\clips\\a b.mp4', (path) => `FILE:${path}`), 'FILE:C:\\clips\\a b.mp4');
  assert.equal(addressOf('https://x.test/a.mp4', () => 'no'), 'https://x.test/a.mp4');
  assert.equal(addressOf('  ', () => 'no'), '');
  const series = base();
  series.packaging = { introUrl: 'file:///i.mp4', endCardUrl: 'file:///e.png' };
  series.seasons[0].episodes[1].recap = { text: 'Last time, the gate fell.', clipIds: [], at: '' };
  const widths = stripWidths(packagingPlan(series, series.seasons[0].episodes[1]));
  assert.deepEqual(widths.map((block) => block.kind), ['recap', 'intro', 'episode', 'endcard']);
  assert.ok(Math.abs(widths.reduce((sum, block) => sum + block.percent, 0) - 100) < 0.5);
});

test('cost report: open ledger wins, saved cost shows, others are not read, totals are partial', () => {
  const series = base();
  series.seasons[0].episodes[2].cost = { at: '', total: 2.5 };
  const report = costReport(series, [{ episodeId: 'e1', cost: 1.25 }, { episodeId: 'e1', cost: null }]);
  assert.deepEqual(report.episodes.map((row) => row.source), ['ledger', 'unread', 'saved']);
  assert.equal(report.series.total, 3.75);
  assert.equal(report.partial, true);
  assert.equal(report.unread, 1);
  series.budget = { limit: 4, currency: '$' };
  assert.equal(costReport(series, [{ episodeId: 'e1', cost: 1.25 }]).budget.state, 'warn80');
  assert.equal(ledgerFromUsage('e1', []).length, 0);
});

test('publish draft: title, description, next and chapter notes', () => {
  const series = base();
  series.publish = { titlePattern: 'S{season}E{episode} | {title}' };
  const first = draftFor(series, 'e1');
  assert.equal(first?.title, 'S01E01 | Start');
  assert.match(first?.description ?? '', /Start goal/);
  assert.match(first?.description ?? '', /Next: S01E02 \| Gate/);
  assert.match(first?.chapterNote ?? '', /No chapters yet/);
  assert.equal(draftFor(series, 'e3')?.description.includes('Next:'), false);
  series.publish.chapters = false;
  assert.match(draftFor(series, 'e1')?.chapterNote ?? '', /switched off/);
  assert.equal(draftFor(series, 'missing'), null);
});

test('cast stages: add, patch, remove, start labels', () => {
  let series = base();
  series.cast = [newMember('character', 'Asha')];
  const id = series.cast[0].id;
  series = addCastStage(series, id, { fromEpisodeId: 'e2', age: '40' });
  const stage = series.cast[0].stages![0];
  assert.equal(startValue(stage), 'e:e2');
  assert.equal(startLabel(series, stage), 'From episode 2');
  series = patchCastStage(series, id, stage.id, startPatch(`s:${series.seasons[0].id}`));
  assert.equal(startLabel(series, series.cast[0].stages![0]), 'From episode 1');
  series = patchCastStage(series, id, stage.id, startPatch('s:gone'));
  assert.match(startLabel(series, series.cast[0].stages![0]), /deleted/);
  series = removeCastStage(series, id, stage.id);
  assert.equal(series.cast[0].stages!.length, 0);
});

test('story time and flashback edits', () => {
  let series = setStoryTime(base(), 'e2', { label: 'Year 1', order: '0' });
  assert.deepEqual(series.seasons[0].episodes[1].storyTime, { label: 'Year 1', order: 0 });
  series = setStoryTime(series, 'e2', { label: 'Year 1', order: '' });
  assert.equal(series.seasons[0].episodes[1].storyTime?.order, 2);
  series = setStoryTime(series, 'e2', { label: '', order: '' });
  assert.equal(series.seasons[0].episodes[1].storyTime, undefined);
  assert.throws(() => setStoryTime(series, 'e2', { label: 'x', order: 'abc' }), /number/);
  assert.throws(() => setFlashback(series, 'e1', true), /no parts/);
  series.seasons[0].episodes[0].parts = [{ id: 'p', title: 'Past', kind: 'chapter' }];
  assert.equal(setFlashback(series, 'e1', true).seasons[0].episodes[0].parts![0].flashback, true);
  assert.equal(setFlashback(setFlashback(series, 'e1', true), 'e1', false).seasons[0].episodes[0].parts![0].flashback, undefined);
});
