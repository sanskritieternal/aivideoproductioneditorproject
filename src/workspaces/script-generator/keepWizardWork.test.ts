import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeDrafted, persistRun } from './runUpdate.ts';
import { getRunAllJob, startRunAllJob } from './runAllJobs.ts';
import { chaptersLost, remapForGrowth, withChapters } from '../../scriptgen/script.ts';
import type { Run } from '../../scriptgen/types.ts';

test('only the drafted part goes onto the newest run (audit F-0069)', () => {
  const before = { universe: { name: 'Old', tone: 'dry' }, props: [] as unknown[], characters: [{ id: 'CH-1', text: 'a' }, { id: 'CH-2', text: 'b' }] };
  const after = { ...before, characters: [before.characters[0], { id: 'CH-2', text: 'drafted' }] };
  const current = { universe: { name: 'Typed meanwhile', tone: 'dry' }, props: [{ id: 'PR-1' }], characters: [{ id: 'CH-1', text: 'typed' }, { id: 'CH-2', text: 'b' }] };
  assert.deepEqual(mergeDrafted(before, after, current), { universe: current.universe, props: current.props, characters: [current.characters[0], after.characters[1]] });
  const drafts = { '0.1': { prompt: '' }, '1.1': { prompt: '' } };
  assert.deepEqual(mergeDrafted(drafts, { '0.1': { prompt: 'ai' }, '1.1': { prompt: '' } }, { '0.1': { prompt: '' }, '1.1': { prompt: 'mine' } }), { '0.1': { prompt: 'ai' }, '1.1': { prompt: 'mine' } });
});

test('an older copy of a run is never written over a newer one (audit F-0071)', async () => {
  const base = { id: 'r', approved: [1], name: 'Film', note: '', updatedAt: '1' } as unknown as Run;
  let stored = { ...base, approved: [1, 2, 3], updatedAt: '3' } as Run;
  const repo = { get: async () => stored, put: async (run: Run) => { stored = run; } };
  await persistRun(repo, base, { ...base, note: 'typed on the old page', updatedAt: '2' } as unknown as Run);
  assert.deepEqual(stored.approved, [1, 2, 3]);
  assert.equal((stored as unknown as { note: string }).note, 'typed on the old page');
});

test('Run all goes on by itself and a film runs only once', async () => {
  let finish: (value: { kind: 'done'; text: string }) => void = () => undefined;
  const work = () => new Promise<{ kind: 'done'; text: string }>((resolve) => { finish = resolve; });
  assert.equal(startRunAllJob('film', work), true);
  assert.equal(startRunAllJob('film', work), false);
  assert.equal(getRunAllJob('film')?.running, true);
  finish({ kind: 'done', text: 'ok' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(getRunAllJob('film')?.running, false);
  assert.equal(getRunAllJob('film')?.result?.text, 'ok');
});

test('fewer growing chapters names what would go and keeps shots with their scenes (audit F-0005)', () => {
  const run = { brief: {}, snapshots: { structure: { beats: [{ name: 'Open', chapters: '1' }, { name: 'Grow', chapters: '1+' }, { name: 'End', chapters: '1' }] } } } as unknown as Run;
  let script = withChapters({ chapters: [], scenes: [], titlePreview: '', growingChapters: 0, approved: false }, run, 3);
  script = { ...script, chapters: script.chapters.map((chapter, i) => ({ ...chapter, title: `T${i + 1}` })), scenes: script.chapters.map((_, i) => ({ chapter: i, slugline: `S${i}` }) as never) };
  assert.deepEqual(chaptersLost(script, run, 2), ['chapter 5 "T5" (1 scene)']);
  assert.deepEqual(chaptersLost(script, run, 4), []);
  const remap = remapForGrowth(script, run, 2);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(remap), [0, 1, 2, 3, null, 4]);
});
