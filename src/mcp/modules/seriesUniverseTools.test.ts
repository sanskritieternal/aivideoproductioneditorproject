import assert from 'node:assert/strict';
import test from 'node:test';
import { newEpisode, newSeason, newSeries } from '../../series/series.ts';
import { createMemoryBackend, createSeriesStore } from '../../series/store.ts';
import { guardPaidTools } from '../paidGuard.ts';
import { createTestContext } from '../mcpHarness.ts';
import { SERIES_TOOL_MODULE, seriesHost } from './seriesTools.ts';

const tools = guardPaidTools(SERIES_TOOL_MODULE).tools;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = async (name: string, args: Record<string, unknown> = {}): Promise<any> => tools.find((tool) => tool.name === name)!.handler(args, createTestContext().ctx);

const start = async () => {
  const store = createSeriesStore(createMemoryBackend());
  let changes = 0;
  seriesHost.override({ store, ask: async () => { throw new Error('no model call expected'); }, changed: () => { changes += 1; } });
  const series = newSeries('Hall');
  series.seasons = [newSeason(1, [newEpisode({ id: 'e1', title: 'One', cliffhanger: 'The door', parts: [{ id: 'p1', title: 'Gate', kind: 'chapter' }] })])];
  series.worldbook.mapImageUrl = 'data:image/png;base64,AAAA';
  await store.save(series);
  return { store, id: series.id, changes: () => changes };
};

test('the new tools are in the series module with the right write flags', () => {
  const names = ['series_world_get', 'series_world_save', 'series_setup_get', 'series_setup_save', 'series_state_get', 'series_state_save', 'series_parts_get'];
  for (const name of names) assert.ok(tools.some((tool) => tool.name === name), name);
  assert.deepEqual(names.filter((name) => tools.find((tool) => tool.name === name)!.writes).sort(), ['series_setup_save', 'series_state_save', 'series_world_save']);
  assert.equal(new Set(tools.map((tool) => tool.name)).size, tools.length);
});

test('world: add, change by name, change by id, remove; the map picture is only a flag', async () => {
  const { id, changes } = await start();
  let world = await call('series_world_save', { seriesId: id, notes: 'A cold land.', universeName: 'Nord', entryKind: 'region', name: 'Great Hall', summary: 'Where the queen sits' });
  assert.equal(world.hasMapPicture, true);
  assert.equal(world.notes, 'A cold land.');
  assert.deepEqual(world.regions.map((entry: { name: string; summary: string }) => [entry.name, entry.summary]), [['Great Hall', 'Where the queen sits']]);
  world = await call('series_world_save', { seriesId: id, entryKind: 'region', name: 'great hall', summary: 'Changed' });
  assert.equal(world.regions.length, 1);
  assert.equal(world.regions[0].summary, 'Changed');
  const regionId = world.regions[0].id;
  world = await call('series_world_save', { seriesId: id, entryKind: 'region', entryId: regionId, name: 'Hall of Kings' });
  assert.equal(world.regions[0].name, 'Hall of Kings');
  world = await call('series_world_save', { seriesId: id, entryKind: 'faction', name: 'The Guard', summary: 'Keep the gate' });
  world = await call('series_world_save', { seriesId: id, entryKind: 'glossary', name: 'Gate-lord', summary: 'A title' });
  assert.equal(world.factions[0].summary, 'Keep the gate');
  assert.equal(world.glossary[0].name, 'Gate-lord');
  assert.equal((await call('series_world_get', { seriesId: id })).universeName, 'Nord');
  world = await call('series_world_save', { seriesId: id, entryKind: 'region', entryId: regionId, remove: true });
  assert.equal(world.regions.length, 0);
  await assert.rejects(call('series_world_save', { seriesId: id, entryKind: 'region', remove: true }), /entryKind and entryId/);
  await assert.rejects(call('series_world_save', { seriesId: id, entryKind: 'faction', entryId: 'nope', name: 'x' }), /no faction "nope"/);
  await assert.rejects(call('series_world_save', { seriesId: id, entryKind: 'castle', name: 'x' }), /must be one of/);
  await assert.rejects(call('series_world_get', { seriesId: 'zzz' }), /no series/);
  assert.ok(changes() >= 6);
});

test('the old world text stays equal to the notes', async () => {
  const { id, store } = await start();
  await call('series_world_save', { seriesId: id, notes: 'New notes' });
  assert.equal((await store.get(id))!.world, 'New notes');
});

test('setup: only the given keys change, null clears, wrong types and unknown keys are refused', async () => {
  const { id } = await start();
  let result = await call('series_setup_save', { seriesId: id, setup: { language: 'en', episodeMinutes: 3, frameChaining: true, pauseRule: 'each-step' }, scriptMode: 'plain' });
  assert.deepEqual(result.setup, { language: 'en', episodeMinutes: 3, frameChaining: true, pauseRule: 'each-step' });
  assert.equal(result.scriptMode, 'plain');
  result = await call('series_setup_save', { seriesId: id, setup: { language: null, music: 'calm' } });
  assert.deepEqual(result.setup, { episodeMinutes: 3, frameChaining: true, pauseRule: 'each-step', music: 'calm' });
  const got = await call('series_setup_get', { seriesId: id });
  assert.equal(got.setup.music, 'calm');
  assert.ok(got.keys.includes('amountPerEpisode'));
  assert.equal(got.scriptModes.length, 3);
  await assert.rejects(call('series_setup_save', { seriesId: id, setup: { colour: 'red' } }), /not a setup key/);
  await assert.rejects(call('series_setup_save', { seriesId: id, setup: { episodeMinutes: 'three' } }), /must be a number/);
  await assert.rejects(call('series_setup_save', { seriesId: id, setup: { amountPerEpisode: -2 } }), /0 or more/);
  await assert.rejects(call('series_setup_save', { seriesId: id, setup: { pauseRule: 'sometimes' } }), /must be one of/);
  await assert.rejects(call('series_setup_save', { seriesId: id, scriptMode: 'novel' }), /must be one of/);
  assert.equal((await call('series_setup_get', { seriesId: id })).setup.pauseRule, 'each-step'); // nothing half saved
});

test('story so far: save replaces the facts of the episode and marks them as an agent\'s, unchecked', async () => {
  const { id } = await start();
  const summary = await call('series_state_get', { seriesId: id });
  assert.deepEqual(summary.episodes.map((entry: { facts: number; cliffhanger: string }) => [entry.facts, entry.cliffhanger]), [[0, 'The door']]);
  assert.equal((await call('series_state_get', { seriesId: id, episodeId: 'e1' })).after, null);
  const saved = await call('series_state_save', { seriesId: id, episodeId: 'e1', facts: [{ subject: 'Meera', kind: 'injury', text: 'Hurt left hand', storyTime: 'Year 3' }, { subject: 'Dev', text: 'Is at the gate', ends: true }] });
  assert.equal(saved.facts, 2);
  const after = (await call('series_state_get', { seriesId: id, episodeId: 'e1' })).after;
  assert.equal(after.by, 'model');
  assert.equal(after.checked, false);
  assert.deepEqual(after.facts.map((fact: { kind: string; verified: string }) => [fact.kind, fact.verified]), [['injury', 'unchecked'], ['status', 'unchecked']]);
  assert.equal(after.facts[1].ends, true);
  await call('series_state_save', { seriesId: id, episodeId: 'e1', facts: [] });
  assert.equal((await call('series_state_get', { seriesId: id, episodeId: 'e1' })).after.facts.length, 0);
  await assert.rejects(call('series_state_save', { seriesId: id, episodeId: 'e1', facts: [{ subject: 'Meera' }] }), /needs a "subject"/);
  await assert.rejects(call('series_state_save', { seriesId: id, episodeId: 'e1', facts: [{ subject: 'M', text: 'x', kind: 'mood' }] }), /must be one of/);
  await assert.rejects(call('series_state_save', { seriesId: id, episodeId: 'e1', facts: 'no' }), /must be a list/);
  await assert.rejects(call('series_state_save', { seriesId: id, episodeId: 'zzz', facts: [] }), /no episode/);
});

test('parts are read for one episode or all', async () => {
  const { id } = await start();
  assert.deepEqual((await call('series_parts_get', { seriesId: id, episodeId: 'e1' })).parts.map((part: { title: string }) => part.title), ['Gate']);
  assert.equal((await call('series_parts_get', { seriesId: id })).episodes[0].number, 1);
  await assert.rejects(call('series_parts_get', { seriesId: id, episodeId: 'zzz' }), /no episode/);
});
