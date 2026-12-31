// Plan 109: opening and editing a project while a run works on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGenerated, mergeProject } from './projectMerge.ts';

const shot = (id: string, more = {}) => ({ shotId: id, shot: Number(id), description: `shot ${id}`, ...more });
const base = { storyBible: { title: 'Kites', logline: 'a' }, shotPrompts: [shot('1'), shot('2')], mediaItems: [] as any[] };
const clip = { videoUrl: 'file:///a/1.mp4', videoVersions: ['file:///a/1.mp4'], selectedVideoIndex: 0 };
const made = { storyBible: { title: 'Kites', logline: 'a' }, shotPrompts: [shot('1', clip), shot('2')], mediaItems: [{ id: 'm1' }] };

test('editing a different item: both are kept, with no question', () => {
  const now = { ...base, shotPrompts: [shot('1'), shot('2', { description: 'mine' })] };
  const result = mergeProject(base, made, now);
  assert.equal(result.parts.shotPrompts[0].videoUrl, clip.videoUrl);
  assert.equal(result.parts.shotPrompts[1].description, 'mine');
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.changed, ['shotPrompts', 'mediaItems']);
});

test('the same value changed by both: mine stays, the generated one is offered and applied only if nothing moved', () => {
  const start = { storyBible: { logline: 'a' } };
  const result = mergeProject(start, { storyBible: { logline: 'generated' } }, { storyBible: { logline: 'mine' } });
  assert.equal(result.parts.storyBible.logline, 'mine');
  assert.deepEqual(result.conflicts.map((entry) => [entry.id, entry.mine, entry.generated]), [['storyBible/logline', 'mine', 'generated']]);
  const used = applyGenerated(result.parts, result.conflicts[0]);
  assert.equal(used.ok && used.parts.storyBible.logline, 'generated');
  assert.equal(applyGenerated({ storyBible: { logline: 'newer' } }, result.conflicts[0]).ok, false);
});

test('a clip for a shot I changed is a take; using it is a choice', () => {
  const now = { ...base, shotPrompts: [shot('1', { description: 'mine' }), shot('2')] };
  const result = mergeProject(base, made, now);
  assert.equal(result.parts.shotPrompts[0].videoUrl, undefined);
  assert.deepEqual(result.parts.shotPrompts[0].videoVersions, clip.videoVersions);
  const offered = result.conflicts.find((entry) => entry.id === 'shotPrompts/1/videoUrl')!;
  const used = applyGenerated(result.parts, offered);
  assert.equal(used.ok && used.parts.shotPrompts[0].videoUrl, clip.videoUrl);
});

test('a shot I deleted stays deleted, and what was made for it is not lost', () => {
  const result = mergeProject(base, made, { ...base, shotPrompts: [shot('2')] });
  assert.equal(result.parts.shotPrompts.length, 1);
  assert.equal((result.conflicts[0].generated as any).videoUrl, clip.videoUrl);
});

test('applying the same change twice changes nothing more', () => {
  const once = mergeProject(base, made, base);
  const twice = mergeProject(base, made, once.parts);
  assert.deepEqual(twice.changed, []);
  assert.deepEqual(twice.conflicts, []);
});
