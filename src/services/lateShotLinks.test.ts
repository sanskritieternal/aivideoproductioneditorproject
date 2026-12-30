// Audit WP-34: clips on the Timeline and chapter times follow the film's shots after they are renumbered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replaceRoughCutClips } from './roughCutReplace.ts';
import { chapterTimestamps } from './publishDetails.ts';

const media = (id: string) => ({ id, name: id, type: 'video' as const, url: '', duration: 8 });
const clip = (id: string, mediaId: string, start: number) => ({ id, mediaId, trackId: 'v1', start, end: start + 8, duration: 8 });

test('a new export replaces the clip of the same shot, not of the same number', () => {
  const clips = [clip('one', 'video-shot-1-100~a', 0), clip('two', 'video-shot-2-100~b', 8)];
  // A shot was inserted before "b": it is number 3 now, and the new shot took number 2.
  const out = replaceRoughCutClips(clips as never, [], [media('video-shot-2-200~new'), media('video-shot-3-200~b')] as never);
  assert.equal(out.clips.find((entry) => entry.id === 'two')!.mediaId, 'video-shot-3-200~b');
  assert.equal(out.clips.find((entry) => entry.id === 'one')!.mediaId, 'video-shot-1-100~a');
  assert.deepEqual(out.added, [2]);
});

test('chapter times follow screen order', () => {
  const shots = [{ shot: 1, sceneNumber: 2, sceneShotNumber: 1 }, { shot: 2, sceneNumber: 1, sceneShotNumber: 1 }];
  assert.deepEqual(chapterTimestamps([{ name: 'A', sceneStart: 1 }, { name: 'B', sceneStart: 2 }], shots, 8).map((line) => line.slice(0, 5)), ['00:00', '00:08']);
});
