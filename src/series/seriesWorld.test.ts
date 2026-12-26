// Plan 108, stages 1 and 3: series version 2, the world book, the map, the season filter, the slice a project receives and the prompt text.
import assert from 'node:assert/strict';
import test from 'node:test';
import { episodeFingerprint } from './sendEpisode.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';
import { createMemoryBackend, createSeriesStore, makeBackup, parseBackup, readSeries } from './store.ts';
import type { Series } from './types.ts';
import {
  addPin, allowedUses, emptyUses, entryVisible, episodesUsing, mapScale, mergeSlice, movePin, pinFromClick, readWorldbook, removePin, setAddedFrom, setHidden, setUse, suggestUses,
  usesCount, visibleEntries, worldPromptText, worldSlice,
} from './worldbook.ts';

const NOW = '2026-12-26T10:00:00.000Z';
const region = (id: string, name: string) => ({ id, name, kind: 'city' as const, summary: `${name} summary`, climate: 'cold', terrain: 'stone', x: 10, y: 10, color: '#fff', notes: '', factionIds: [] as string[] });
const faction = (id: string, name: string, base?: string) => ({ id, name, archetype: 'order', influence: '', leader: '', baseRegionId: base, color: '#000', agenda: `${name} agenda`, beliefs: '', allies: '', rivals: '', notes: '' });

const withWorld = (): Series => {
  const series = newSeries('The Iron Crown', {
    seasons: [newSeason(1, [newEpisode({ id: 'e1', script: 'Maren walks into Winterhold. The Night Watch waits.' }), newEpisode({ id: 'e2' })]), newSeason(2, [newEpisode({ id: 'e3' })])],
  }, NOW);
  series.worldbook = {
    ...series.worldbook, universeName: 'Iron Crown', genre: 'fantasy', rules: 'No lies on the steps.', notes: 'old text',
    mapRegions: [region('r1', 'Winterhold'), region('r2', 'The Wall'), { ...region('r3', 'Port Ember'), factionIds: ['f1'] }],
    factions: [faction('f1', 'Night Watch', 'r2'), faction('f2', 'Free Folk')],
    environments: [], glossary: [{ id: 'g1', term: 'Black feather', meaning: 'seen before a death', visualCue: 'glossy blue edge' }],
  };
  series.world = 'old text';
  return series;
};

test('a version 1 record opens as version 2; its world text is kept word for word', () => {
  const old = { id: 's1', version: 1, title: 'Old', genreId: '', language: 'hi', episodeSeconds: 90, idea: 'i', world: 'A sweet shop family in Jaipur.', cast: [], seasons: [{ id: 'a', title: 'Season 1', goal: '', episodes: [{ id: 'x', script: 'hello', title: 'E1' }] }], createdAt: NOW, updatedAt: NOW };
  const read = readSeries(old)!;
  assert.equal(read.version, 2);
  assert.equal(read.worldbook.notes, 'A sweet shop family in Jaipur.');
  assert.equal(read.world, 'A sweet shop family in Jaipur.');
  assert.equal(read.scriptMode, 'plain-blueprint');
  assert.deepEqual(read.worldbook.mapPins, []);
  assert.equal(read.seasons[0].episodes[0].script, 'hello');
  assert.equal(readSeries(JSON.parse(JSON.stringify(read)))!.worldbook.notes, read.worldbook.notes);
});

test('a backup of version 1 still opens, and a new one is written as version 2', () => {
  const v1 = JSON.stringify({ kind: 'ai-video-series-backup', version: 1, savedAt: NOW, series: [{ id: 's1', version: 1, title: 'Old', seasons: [], world: 'w' }] });
  assert.equal(parseBackup(v1)[0].worldbook.notes, 'w');
  const text = makeBackup([withWorld()], NOW);
  assert.equal(JSON.parse(text).version, 2);
  assert.equal(parseBackup(text)[0].worldbook.mapRegions.length, 3);
  assert.throws(() => parseBackup(JSON.stringify({ kind: 'ai-video-series-backup', version: 3, series: [] })), /newer version/);
});

test('map pins: place, move, replace the pin of an entry, remove, clamp, click position', () => {
  let world = withWorld().worldbook;
  world = addPin(world, { x: 30, y: 42, entryKind: 'region', entryId: 'r1', id: 'p1' });
  world = addPin(world, { x: 120, y: -5, entryKind: 'region', entryId: 'r2', id: 'p2' });
  assert.deepEqual(world.mapPins.map((pin) => [pin.id, pin.x, pin.y]), [['p1', 30, 42], ['p2', 100, 0]]);
  world = movePin(world, 'p1', 31.26, 40);
  assert.equal(world.mapPins[0].x, 31.3);
  world = addPin(world, { x: 5, y: 5, entryKind: 'region', entryId: 'r1', id: 'p3' });
  assert.equal(world.mapPins.filter((pin) => pin.entryId === 'r1').length, 1);
  assert.equal(removePin(world, 'p2').mapPins.some((pin) => pin.id === 'p2'), false);
  assert.deepEqual(pinFromClick({ left: 100, top: 50, width: 400, height: 200 }, 300, 150), { x: 50, y: 50 });
});

test('the map picture is scaled to 2,048 px on the long side and never enlarged', () => {
  assert.deepEqual(mapScale(4096, 2048), { width: 2048, height: 1024, scaled: true });
  assert.deepEqual(mapScale(1000, 3000), { width: 683, height: 2048, scaled: true });
  assert.deepEqual(mapScale(800, 600), { width: 800, height: 600, scaled: false });
});

test('the fingerprint of a series without world use is the same as before; using the world changes it', () => {
  const series = withWorld();
  const episode = series.seasons[0].episodes[0];
  const plain = episodeFingerprint(series, episode);
  assert.equal(plain, episodeFingerprint({ ...series, worldbook: { ...series.worldbook, factions: [] } }, episode), 'unused world entries do not matter');
  const used = setUse(episode, 'regions', 'r1', true);
  assert.notEqual(episodeFingerprint(series, used), plain);
  const edited = { ...series, worldbook: { ...series.worldbook, mapRegions: series.worldbook.mapRegions.map((entry) => (entry.id === 'r1' ? { ...entry, summary: 'changed' } : entry)) } };
  assert.notEqual(episodeFingerprint(edited, used), episodeFingerprint(series, used));
  assert.equal(episodeFingerprint(edited, episode), plain, 'an unused entry changing does not flip the episode');
});

test('season filter: hide an entry from a season, add an entry that exists from a season on', () => {
  let series = withWorld();
  const [s1, s2] = series.seasons;
  series = setHidden(series, s2.id, 'regions', 'r2', true);
  assert.equal(entryVisible(series, s1.id, 'regions', 'r2'), true);
  assert.equal(entryVisible(series, s2.id, 'regions', 'r2'), false);
  series = setAddedFrom(series, s2.id, 'factions', 'f2');
  assert.equal(entryVisible(series, s1.id, 'factions', 'f2'), false);
  assert.equal(entryVisible(series, s2.id, 'factions', 'f2'), true);
  assert.deepEqual(visibleEntries(series, s1.id).factions.map((entry) => entry.id), ['f1']);
  assert.deepEqual(allowedUses(series, s1.id, { ...emptyUses(), factions: ['f1', 'f2'] }).factions, ['f1']);
  const used = setUse(series.seasons[0].episodes[0], 'regions', 'r2', true);
  assert.equal(episodesUsing({ ...series.seasons[0], episodes: [used] }, 'regions', 'r2').length, 1);
});

test('suggest from the script finds names, only entries the season allows', () => {
  const series = withWorld();
  const uses = suggestUses(series, series.seasons[0].id, series.seasons[0].episodes[0].script);
  assert.deepEqual(uses.regions, ['r1']);
  assert.deepEqual(uses.factions, ['f1']);
  assert.deepEqual(uses.glossary, []);
});

test('the slice has exactly the used entries with stable ids; pins give the map position', () => {
  let series = withWorld();
  series = { ...series, worldbook: addPin(series.worldbook, { x: 44, y: 22, entryKind: 'region', entryId: 'r1' }) };
  let episode = series.seasons[0].episodes[0];
  episode = setUse(setUse(setUse(episode, 'regions', 'r1', true), 'factions', 'f1', true), 'glossary', 'g1', true);
  const slice = worldSlice(series, episode);
  assert.deepEqual(slice.mapRegions.map((entry) => entry.id), ['series-r1']);
  assert.deepEqual([slice.mapRegions[0].x, slice.mapRegions[0].y], [44, 22]);
  assert.deepEqual(slice.factions.map((entry) => entry.id), ['series-f1']);
  assert.equal(slice.factions[0].baseRegionId, undefined, 'the base place is not used by this episode');
  assert.deepEqual(slice.glossary.map((entry) => entry.id), ['series-g1']);
  assert.match(slice.history, /old text/);
  assert.equal(slice.universeName, 'Iron Crown');
});

test('updating a project: a changed series entry reaches an unedited entry, an edited one is kept, new ones are added', () => {
  const series = withWorld();
  const episode = setUse(setUse(series.seasons[0].episodes[0], 'regions', 'r1', true), 'regions', 'r2', true);
  const kept = worldSlice(series, episode);
  let project = { ...kept, mapRegions: kept.mapRegions.map((entry) => (entry.id === 'series-r2' ? { ...entry, summary: 'my own words' } : entry)) };
  const changed = { ...series, worldbook: { ...series.worldbook, mapRegions: series.worldbook.mapRegions.map((entry) => ({ ...entry, summary: `${entry.name} new` })) } };
  const next = worldSlice(changed, setUse(episode, 'regions', 'r3', true));
  project = mergeSlice(project, kept, next);
  const byId = Object.fromEntries(project.mapRegions.map((entry) => [entry.id, entry.summary]));
  assert.equal(byId['series-r1'], 'Winterhold new');
  assert.equal(byId['series-r2'], 'my own words');
  assert.equal(byId['series-r3'], 'Port Ember new');
});

test('prompt text carries only the used entries and says what it cut', () => {
  const series = withWorld();
  const none = worldPromptText(series, series.seasons[0].episodes[0]);
  assert.match(none.text, /World: Iron Crown/);
  assert.doesNotMatch(none.text, /Winterhold/);
  let episode = setUse(series.seasons[0].episodes[0], 'regions', 'r1', true);
  episode = setUse(episode, 'factions', 'f1', true);
  const some = worldPromptText(series, episode);
  assert.match(some.text, /Place Winterhold/);
  assert.match(some.text, /Faction Night Watch/);
  assert.equal(some.cut, false);
  const tight = worldPromptText(series, episode, 90);
  assert.equal(tight.cut, true);
  assert.ok(tight.text.length <= 90);
  assert.equal(usesCount(episode.uses), 2);
});

test('the store keeps the world book, and an old writer that sets only the text field still wins', async () => {
  const store = createSeriesStore(createMemoryBackend());
  const saved = await store.save(withWorld());
  assert.equal((await store.get(saved.id))!.worldbook.mapRegions.length, 3);
  await store.update(saved.id, (series) => ({ ...series, world: 'written by an old tool' }));
  assert.equal((await store.get(saved.id))!.worldbook.notes, 'written by an old tool');
  assert.equal(readWorldbook(undefined, 'x').notes, 'x');
});

test('a series with 10 seasons and 300 episodes of 2,000 words saves and lists fast', async () => {
  const words = 'word '.repeat(2000);
  const series = newSeries('Long', { seasons: Array.from({ length: 10 }, (_, s) => newSeason(s + 1, Array.from({ length: 30 }, (_, e) => newEpisode({ id: `e${s}-${e}`, script: words })))) }, NOW);
  const store = createSeriesStore(createMemoryBackend());
  const start = Date.now();
  await store.save(series);
  const list = await store.list();
  assert.equal(list[0].seasons.reduce((sum, season) => sum + season.episodes.length, 0), 300);
  assert.ok(Date.now() - start < 2000, 'a save and a list stay quick');
  assert.ok(JSON.stringify(series).length < 20 * 1024 * 1024);
});
