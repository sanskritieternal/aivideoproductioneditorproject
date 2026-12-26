import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exportPackage, importPackage, packageName, PACKAGE_KIND, readPackageInfo } from './packageFile.ts';
import { attachStage } from './placeStage.ts';
import { newEpisode, newMember, newSeason, newSeries } from './series.ts';
import { makeBackup } from './store.ts';
import type { Series } from './types.ts';

const series = (title = 'Hall', id = 's1'): Series => {
  const s = newSeries(title, { id });
  s.folder = 'C:/Users/me/Series/Hall';
  s.worldbook.notes = 'A cold land.';
  s.worldbook.mapImageUrl = 'data:image/png;base64,AAAA';
  s.worldbook.mapRegions = [{ id: 'r1', name: 'Great Hall' } as never];
  s.worldbook.mapPins = [{ id: 'p1', x: 10, y: 20, entryKind: 'region', entryId: 'r1' }];
  s.worldbook = attachStage({ ...s }, 'r1', { scene: { assets: [], note: 'x' }, models: [{ name: 'Chair', path: 'C:/m/chair.glb' }] }).worldbook;
  const meera = newMember('character', 'Meera');
  meera.imageUrl = 'data:image/png;base64,BBBB';
  s.cast = [meera];
  s.seasons = [newSeason(1, [newEpisode({ id: 'e1', title: 'One', script: 'Hi.', sends: [{ at: 't', stage: 'final', projectPath: 'C:/p', projectName: 'P', fingerprint: 'f' }] })])];
  return s;
};
const ids = () => { let n = 0; return () => `fresh-${(n += 1)}`; };

test('export keeps the world, map, pins, stages and pictures, and leaves out the project folders', () => {
  const text = exportPackage(series(), '2026-12-26T00:00:00.000Z');
  const data = JSON.parse(text);
  assert.equal(data.kind, PACKAGE_KIND);
  assert.equal(data.version, 2);
  const out = data.series[0];
  assert.equal(out.worldbook.mapImageUrl, 'data:image/png;base64,AAAA');
  assert.equal(out.worldbook.mapPins.length, 1);
  assert.equal(out.worldbook.stages.r1.models[0].path, 'C:/m/chair.glb');
  assert.equal(out.cast[0].imageUrl, 'data:image/png;base64,BBBB');
  assert.equal(out.folder, undefined);
  assert.deepEqual(out.seasons[0].episodes[0].sends, []);
  assert.equal(out.seasons[0].episodes[0].script, 'Hi.');
});

test('a round trip gives the same series (minus the folders) with a new id only when the id is taken', () => {
  const original = series();
  const text = exportPackage(original);
  const [same] = importPackage(text, [], ids());
  assert.equal(same.id, 's1');
  assert.equal(same.title, 'Hall');
  assert.deepEqual(same.worldbook, original.worldbook);
  assert.equal(same.cast[0].imageUrl, original.cast[0].imageUrl);
  assert.equal(same.folder, undefined);
  const [copy] = importPackage(text, ['s1'], ids());
  assert.equal(copy.id, 'fresh-1');
  assert.equal(copy.title, 'Hall (imported)');
  assert.deepEqual(copy.worldbook, original.worldbook);
});

test('several series: an id taken by an earlier one in the same file is also a copy; the fresh id is never one already taken', () => {
  const text = exportPackage([series('A', 's1'), series('B', 's1'), series('C', 's2')]);
  let n = 0;
  const fresh = () => (n += 1) === 1 ? 's2' : `f${n}`; // first try collides with s2
  const result = importPackage(text, new Set(['s9']), fresh);
  assert.deepEqual(result.map((s) => [s.id, s.title]), [['s1', 'A'], ['f2', 'B (imported)'], ['s2', 'C']]);
  assert.equal(new Set(result.map((s) => s.id)).size, 3);
});

test('version 1 packages and the older backup file are read', () => {
  const old = JSON.parse(exportPackage(series()));
  old.version = 1;
  delete old.series[0].worldbook;
  delete old.series[0].scriptMode;
  old.series[0].version = 1;
  old.series[0].world = 'Old world text.';
  const [one] = importPackage(JSON.stringify(old), [], ids());
  assert.equal(one.version, 2);
  assert.equal(one.worldbook.notes, 'Old world text.');
  assert.equal(one.scriptMode, 'plain-blueprint');
  const backup = makeBackup([series('Backed', 'b1')]);
  const [fromBackup] = importPackage(backup, ['b1'], ids());
  assert.equal(fromBackup.title, 'Backed (imported)');
  assert.equal(readPackageInfo(backup).kind, 'backup');
});

test('files that are not packages give plain messages and nothing is imported', () => {
  assert.throws(() => importPackage('not json', [], ids()), /cannot be read/);
  assert.throws(() => importPackage('[]', [], ids()), /cannot be read|not a series package/);
  assert.throws(() => importPackage(JSON.stringify({ kind: 'other', series: [] }), [], ids()), /not a series package/);
  assert.throws(() => importPackage(JSON.stringify({ kind: PACKAGE_KIND, version: 3, series: [{}] }), [], ids()), /newer version/);
  assert.throws(() => importPackage(JSON.stringify({ kind: PACKAGE_KIND, version: 2, series: [{ nope: 1 }] }), [], ids()), /no series/);
  assert.equal(importPackage(`\uFEFF${exportPackage(series())}`, [], ids()).length, 1);
});

test('package info and file name', () => {
  const info = readPackageInfo(exportPackage([series('A', 's1'), series('B', 's2')]));
  assert.equal(info.kind, 'package');
  assert.equal(info.version, 2);
  assert.deepEqual(info.series[0], { id: 's1', title: 'A', seasons: 1, episodes: 1, cast: 1, stages: 1 });
  assert.equal(packageName([series('Great Hall!')], '2026-12-26T10:00:00Z'), 'Great_Hall_package_2026-12-26.json');
  assert.equal(packageName([series('A'), series('B')], '2026-12-26T10:00:00Z'), 'series_package_2026-12-26.json');
});
