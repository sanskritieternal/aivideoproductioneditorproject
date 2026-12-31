// Plan 109: results reach the project that asked, never the one on screen, and a second delivery changes nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRunApplier, type OpenProject, type SavedChange } from './runEditor.ts';

const shot = { shotId: 's1', shot: 1, description: 'a boy' };
const output = { list: 'shotPrompts' as const, before: shot, after: { ...shot, videoUrl: 'file:///A/v.mp4', videoVersions: ['file:///A/v.mp4'] }, media: [{ id: 'm1' }], usage: [{ id: 'u1' }] };

const setup = (path: string) => {
  const state: Record<string, any[]> = { shotPrompts: [{ shotId: 's1', shot: 1, description: 'a girl in B' }], references: [], mediaItems: [], usage: [] };
  const saved: Record<string, any> = { shotPrompts: [shot], mediaItems: [], usage: [] };
  const open: OpenProject = { path, records: (list) => state[list], update: (list, change) => { state[list] = change(state[list]); }, addUsage: (entries) => { state.usage.push(...entries); } };
  const apply = createRunApplier(() => open, async (_folder, changes: SavedChange[], usage) => {
    for (const { field, value } of changes) saved[field] = value(saved[field]);
    saved.usage.push(...usage);
  });
  return { state, saved, apply };
};

test('while another project is open, the result is written to the saved copy of its own', async () => {
  const t = setup('/B');
  await t.apply('/A', [output]);
  assert.deepEqual(t.state.shotPrompts, [{ shotId: 's1', shot: 1, description: 'a girl in B' }]);
  assert.deepEqual(t.state.mediaItems, []);
  assert.equal(t.saved.shotPrompts[0].videoUrl, 'file:///A/v.mp4');
  assert.equal(t.saved.mediaItems.length, 1);
  await t.apply('/A', [output]);
  assert.deepEqual(t.saved.shotPrompts[0].videoVersions, ['file:///A/v.mp4']);
  assert.equal(t.saved.mediaItems.length, 1);
});

test('while its project is open, the result goes on screen and a later edit is flagged', async () => {
  const t = setup('C:\\Films\\A');
  t.state.shotPrompts = [{ ...shot, description: 'changed' }];
  const answer = await t.apply('c:/films/a/', [output]);
  assert.match(answer.review || '', /description changed/);
  assert.equal((t.state.shotPrompts[0] as any).videoUrl, undefined);
  assert.deepEqual((t.state.shotPrompts[0] as any).videoVersions, ['file:///A/v.mp4']);
  assert.equal(t.saved.shotPrompts[0].videoUrl, undefined);
});
