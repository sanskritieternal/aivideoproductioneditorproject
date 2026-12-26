import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_CHOREOGRAPHY_STATE } from '../choreography/types.ts';
import type { SetDesignState } from '../types';
import { addScoreTemplate, attachStage, missingModels, removeScoreTemplate, removeStage, replaceStage, sceneBytes, STAGE_LIMIT_BYTES, stageFromProject, stageIntoProject, stageEntries } from './placeStage.ts';
import { newSeries } from './series.ts';
import type { Series } from './types.ts';

const base = (): Series => {
  const series = newSeries('Hall');
  series.worldbook.mapRegions = [{ id: 'r1', name: 'Great Hall' } as never];
  series.worldbook.environments = [{ id: 'e1', name: 'Courtyard' } as never];
  return series;
};
const scene = (names: string[] = ['table']): SetDesignState => ({
  assets: names.map((name, at) => ({ id: `a${at}`, name, kind: 'primitive', primitive: 'box', position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } }) as never),
  lights: [], grid: { enabled: true, size: 30, divisions: 30, snapEnabled: true, snap: 0.5 }, camera: { position: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, fov: 45 },
});
const empty = (): SetDesignState => scene([]);

test('attach, replace and remove a stage on a region and an environment', () => {
  let series = attachStage(base(), 'r1', { scene: scene() }, '2026-01-01');
  assert.equal(series.worldbook.stages?.r1.updatedAt, '2026-01-01');
  assert.ok((series.worldbook.stages?.r1.bytes ?? 0) > 10);
  series = attachStage(series, 'e1', { scene: scene(['tree']) });
  assert.deepEqual(Object.keys(series.worldbook.stages ?? {}).sort(), ['e1', 'r1']);
  series = replaceStage(series, 'r1', { scene: scene(['throne']) });
  assert.equal(((series.worldbook.stages?.r1.scene as SetDesignState).assets[0]).name, 'throne');
  series = removeStage(series, 'r1');
  assert.deepEqual(Object.keys(series.worldbook.stages ?? {}), ['e1']);
  assert.equal(removeStage(series, 'nope'), series);
  assert.throws(() => replaceStage(base(), 'r1', { scene: scene() }), /no stage yet/);
});

test('does not mutate the series and refuses unknown places and missing scenes', () => {
  const series = base();
  attachStage(series, 'r1', { scene: scene() });
  assert.equal(series.worldbook.stages, undefined);
  assert.throws(() => attachStage(series, 'zzz', { scene: scene() }), /not in the world book/);
  assert.throws(() => attachStage(series, 'r1', { scene: null }), /no 3D scene/);
  assert.deepEqual(stageEntries(series).map((entry) => entry.kind), ['region', 'environment']);
});

test('the 5 MB limit is measured in bytes of JSON and says so in plain English', () => {
  const big = { blob: 'x'.repeat(STAGE_LIMIT_BYTES) };
  assert.ok(sceneBytes(big) > STAGE_LIMIT_BYTES);
  assert.throws(() => attachStage(base(), 'r1', { scene: big }), /5\.0 MB/);
  const edge = { blob: 'x'.repeat(STAGE_LIMIT_BYTES - 20) };
  assert.ok(sceneBytes(edge) <= STAGE_LIMIT_BYTES);
  assert.ok(attachStage(base(), 'r1', { scene: edge }));
  // multi-byte characters count as bytes, not letters
  assert.equal(sceneBytes({ a: 'é' }), JSON.stringify({ a: 'é' }).length + 1);
});

test('models are kept by path only', () => {
  const series = attachStage(base(), 'r1', { scene: scene(), models: [{ name: 'Chair', path: 'C:/m/chair.glb' }, { name: 'Dup', path: 'C:/m/chair.glb' }] });
  assert.equal(series.worldbook.stages?.r1.models.length, 1);
  assert.throws(() => attachStage(base(), 'r1', { scene: scene(), models: [{ name: 'x', path: 'data:model/gltf;base64,AAAA' }] }), /path on this computer/);
  assert.throws(() => attachStage(base(), 'r1', { scene: scene(), models: [{ name: 'x', path: ' ' }] }), /no path/);
  const stage = series.worldbook.stages!.r1;
  assert.deepEqual(missingModels(stage, () => true), []);
  assert.deepEqual(missingModels(stage, () => false).map((model) => model.path), ['C:/m/chair.glb']);
});

test('score templates are added, replaced by name and removed', () => {
  let series = attachStage(base(), 'r1', { scene: scene() });
  series = addScoreTemplate(series, 'r1', { name: 'Slow push', text: 'shot a' });
  series = addScoreTemplate(series, 'r1', { name: 'Slow push', text: 'shot b' });
  series = addScoreTemplate(series, 'r1', { name: 'Wide', text: 'shot c', id: 'w' });
  assert.equal(series.worldbook.stages?.r1.scores.length, 2);
  assert.equal(series.worldbook.stages?.r1.scores[0].text, 'shot b');
  assert.throws(() => addScoreTemplate(series, 'r1', { name: 'x', text: '  ' }), /empty/);
  series = removeScoreTemplate(series, 'r1', 'w');
  assert.deepEqual(series.worldbook.stages?.r1.scores.map((score) => score.name), ['Slow push']);
  assert.throws(() => addScoreTemplate(base(), 'r1', { name: 'x', text: 'y' }), /no stage/);
});

test('stage into a project with no scene: the scene goes in as the project scene and scores join the library', () => {
  const series = addScoreTemplate(attachStage(base(), 'r1', { scene: scene() }), 'r1', { name: 'Push', text: 'shot one' });
  const stage = series.worldbook.stages!.r1;
  const result = stageIntoProject(stage, 'Great Hall', { setDesign: null, choreography: EMPTY_CHOREOGRAPHY_STATE });
  assert.equal(result.sceneApplied, true);
  assert.equal(result.alternative, undefined);
  assert.equal(result.setDesign?.assets[0].name, 'table');
  assert.deepEqual(result.scoresAdded, ['Great Hall - Push']);
  assert.equal(result.choreography.savedScores?.[0].scoreText, 'shot one');
  assert.equal(EMPTY_CHOREOGRAPHY_STATE.savedScores, undefined);
  const again = stageIntoProject(stage, 'Great Hall', { setDesign: result.setDesign, choreography: result.choreography, appliedMark: result.appliedMark });
  assert.equal(again.sceneApplied, true);
  assert.deepEqual(again.scoresAdded, []); // same text: no double entry
  assert.equal(again.choreography.savedScores?.length, 1);
  assert.equal(stageIntoProject(stage, 'Great Hall', { setDesign: empty(), choreography: EMPTY_CHOREOGRAPHY_STATE }).sceneApplied, true);
});

test('an owner scene is never overwritten; the series scene comes back as an alternative named (series)', () => {
  const stage = attachStage(base(), 'r1', { scene: scene(['table']) }).worldbook.stages!.r1;
  const first = stageIntoProject(stage, 'Great Hall', { setDesign: null, choreography: EMPTY_CHOREOGRAPHY_STATE });
  const edited = { ...first.setDesign!, assets: [...first.setDesign!.assets, ...scene(['my lamp']).assets] };
  const result = stageIntoProject(stage, 'Great Hall', { setDesign: edited, choreography: first.choreography, appliedMark: first.appliedMark });
  assert.equal(result.sceneApplied, false);
  assert.equal(result.setDesign, edited);
  assert.equal(result.alternative?.name, 'Great Hall (series)');
  assert.match(result.note, /kept/);
  // a scene with no mark at all that has objects is the owner's too
  assert.equal(stageIntoProject(stage, 'Great Hall', { setDesign: scene(['x']), choreography: EMPTY_CHOREOGRAPHY_STATE }).sceneApplied, false);
});

test('a score with the same name and other text gets a number', () => {
  let series = attachStage(base(), 'r1', { scene: scene() });
  series = addScoreTemplate(series, 'r1', { name: 'Push', text: 'new text' });
  const state = { ...EMPTY_CHOREOGRAPHY_STATE, savedScores: [{ id: 'x', name: 'Great Hall - Push', scoreText: 'old text', updatedAt: '2026-01-01' }] };
  const result = stageIntoProject(series.worldbook.stages!.r1, 'Great Hall', { setDesign: null, choreography: state });
  assert.deepEqual(result.scoresAdded, ['Great Hall - Push 2']);
  assert.equal(result.choreography.savedScores?.find((entry) => entry.id === 'x')?.scoreText, 'old text');
});

test('stage from a project takes the scene, chosen scores and model files by path', () => {
  const withModel = scene(['chair']);
  (withModel.assets[0] as { kind: string; url: string }).kind = 'model';
  (withModel.assets[0] as { url: string }).url = 'file:///C:/m/chair.glb';
  const choreography = { ...EMPTY_CHOREOGRAPHY_STATE, savedScores: [{ id: 's1', name: 'One', scoreText: 'a', updatedAt: 't' }, { id: 's2', name: 'Two', scoreText: 'b', updatedAt: 't' }] };
  const input = stageFromProject({ setDesign: withModel, choreography }, ['s2', 'missing']);
  assert.deepEqual(input.scores, [{ id: 's2', name: 'Two', text: 'b' }]);
  assert.deepEqual(input.models, [{ name: 'chair', path: 'C:/m/chair.glb' }]);
  assert.throws(() => stageFromProject({ setDesign: null, choreography }), /no 3D scene/);
  assert.throws(() => stageFromProject({ setDesign: empty(), choreography }), /no 3D scene/);
  assert.ok(attachStage(base(), 'r1', input));
});
