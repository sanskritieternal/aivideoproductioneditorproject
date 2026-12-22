import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryBackend, createSeriesStore } from '../../series/store.ts';
import { buildEpisodeProject } from '../../series/sendEpisode.ts';
import type { StoryBible } from '../../types.ts';
import { guardPaidTools } from '../paidGuard.ts';
import { createTestContext } from '../mcpHarness.ts';
import { SERIES_TOOL_MODULE, seriesHost } from './seriesTools.ts';

const tools = guardPaidTools(SERIES_TOOL_MODULE).tools;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = async (name: string, args: Record<string, unknown> = {}, ctx = createTestContext().ctx): Promise<any> => tools.find((tool) => tool.name === name)!.handler(args, ctx);
const start = (ask: () => Promise<string> = async () => { throw new Error('no model call expected'); }) => {
  const store = createSeriesStore(createMemoryBackend());
  let changes = 0;
  seriesHost.override({ store, ask, changed: () => { changes += 1; } });
  return { store, changes: () => changes };
};

test('an agent makes a series, cuts the story, moves a break and fills an episode', async () => {
  const { changes } = start();
  const { seriesId } = await call('series_save', { title: 'Asli Malkin', genreId: 'revenge', storyText: Array.from({ length: 6 }, (_, n) => `Part ${n} of the story.`).join('\n\n') });
  const cut = await call('series_find_breaks', { seriesId, count: 3 });
  const [first, second] = cut.seasons[0].episodes;
  assert.equal(cut.seasons[0].episodes.length, 3);
  assert.equal((await call('series_move_break', { seriesId, episodeId: first.episodeId, paragraphs: -1 })).moved, true);
  await call('series_save_cast', { seriesId, kind: 'character', name: 'Meera', clothes: 'red saree', hair: 'one braid' });
  const { cast } = await call('series_save_cast', { seriesId, kind: 'character', name: 'meera', lookName: 'Injured', clothes: 'torn red saree' });
  assert.deepEqual(cast.map((member: { looks: Array<{ clothes?: string }> }) => member.looks.map((look) => look.clothes)), [['red saree', 'torn red saree']]);
  await call('series_save_episode', { seriesId, episodeId: second.episodeId, script: 'One.' });
  await assert.rejects(call('series_save_episode', { seriesId, episodeId: second.episodeId, script: 'Two.' }), /already has a script/);
  await assert.rejects(call('series_save', { seriesId, storyText: 'new' }), /replaceStory/);
  assert.equal((await call('series_get', { seriesId, episodeId: second.episodeId })).episode.script, 'One.');
  assert.ok(changes() >= 6);
});

test('asking the text model needs confirm; an invented quote is not returned', async () => {
  const { store } = start(async () => JSON.stringify({ hook: { found: true, quote: 'Not in the text', why: 'x' }, turn: { found: false }, cliffhanger: { found: false } }));
  const { seriesId } = await call('series_save', { title: 'S' });
  const { episodeId } = await call('series_save_episode', { seriesId, script: 'Meera waits at the door.' });
  await assert.rejects(call('series_ask', { seriesId, episodeId, what: 'checklist' }), /confirm: true/);
  const { checks } = await call('series_ask', { seriesId, episodeId, what: 'checklist', confirm: true });
  assert.equal(checks[0].state, 'unproven');
  assert.equal(checks[0].quote, undefined);
  assert.equal(tools.filter((tool) => tool.cost === 'paid').length, 1);
  assert.ok(await store.get(seriesId));
});

test('locks and reviews read the open project, and only when it is the right one', async () => {
  const { store } = start();
  const { seriesId } = await call('series_save', { title: 'S' });
  await call('series_save_cast', { seriesId, kind: 'character', name: 'Meera', clothes: 'red saree', hair: 'one braid' });
  const { episodeId } = await call('series_save_episode', { seriesId, script: 'Meera waits.' });
  assert.equal((await call('series_check_locks')).linked, false);
  await assert.rejects(call('series_review', { seriesId, episodeId, kind: 'storyboard' }), /not open/);
  const project = buildEpisodeProject((await store.get(seriesId))!, episodeId, { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as StoryBible, '2026-12-23T00:00:00.000Z');
  const { ctx } = createTestContext({ extras: { storyBible: project.storyBible, shotPrompts: [{ shot: 1, prompt: 'Meera waits', description: '', characters: ['Raj'] }] } });
  assert.deepEqual((await call('series_check_locks', {}, ctx)).problems.map((entry: { what: string }) => entry.what), ['not-listed']);
  assert.ok((await call('series_review', { seriesId, episodeId, kind: 'storyboard' }, ctx)).problems.length >= 1);
});
