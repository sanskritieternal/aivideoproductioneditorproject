// Plan 108 follow-up: the intro and end card on the real timeline type.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { MediaItem, TimelineClip } from '../types.ts';
import { packagedClips, packMediaId, packMediaItem, planForEpisode } from './timelineBridge.ts';
import { newEpisode, newSeries } from './series.ts';
import type { Series } from './types.ts';

const clip = (id: string, start: number, end: number): TimelineClip => ({ id, mediaId: `m-${id}`, trackId: 'video-1', start, end, duration: end - start, speed: 1, sourceIn: 0, sourceOut: end - start, effect: null });
const series = (): Series => {
  const s = newSeries('Hall');
  s.seasons[0].episodes = [newEpisode({ id: 'e1', title: 'One' })];
  s.packaging = { introUrl: 'file:///i.mp4', introName: 'Intro', introSeconds: 4, endCardUrl: 'file:///card.png', endCardSeconds: 3 };
  return s;
};

test('intro and end card become real timeline clips with media items', () => {
  const s = series();
  const plan = planForEpisode(s, 'e1', 60)!;
  const cut = [clip('c1', 0, 10), clip('c2', 10, 25)];
  const made = packagedClips(cut, [], plan);
  assert.deepEqual(made.clips.map((entry) => [entry.id, entry.start, entry.end]), [['series-pack:intro', 0, 4], ['c1', 4, 14], ['c2', 14, 29], ['series-pack:endcard', 29, 32]]);
  const intro = made.clips[0];
  assert.equal(intro.mediaId, packMediaId('intro'));
  assert.equal(intro.effect, null);
  assert.equal(intro.speed, 1);
  assert.equal(intro.sourceOut, 4);
  assert.equal(made.added, 2);
  assert.deepEqual(made.media.map((item) => [item.id, item.type, item.url, item.duration]), [[packMediaId('intro'), 'video', 'file:///i.mp4', 4], [packMediaId('endcard'), 'image', 'file:///card.png', 3]]);
  assert.deepEqual(cut.map((entry) => entry.id), ['c1', 'c2'], 'the input is not changed');
});

test('it is never added twice, and media already in the bin is not made again', () => {
  const plan = planForEpisode(series(), 'e1')!;
  const first = packagedClips([clip('c1', 0, 10)], [], plan);
  const bin: MediaItem[] = first.media;
  const second = packagedClips(first.clips, bin, plan);
  assert.deepEqual(second.clips, first.clips);
  assert.equal(second.clips.filter((entry) => entry.id.startsWith('series-pack:')).length, 2);
  assert.deepEqual(second.media, []);
  const third = packagedClips(second.clips, bin, plan);
  assert.deepEqual(third.clips, first.clips);
});

test('manual packaging, a missing episode and a series without packaging change nothing', () => {
  const s = series();
  s.packaging = { ...s.packaging, mode: 'manual' };
  const cut = [clip('c1', 0, 10)];
  assert.deepEqual(packagedClips(cut, [], planForEpisode(s, 'e1')!).clips, cut);
  assert.equal(planForEpisode(s, 'nope'), null);
  assert.equal(planForEpisode(null, 'e1'), null);
  const bare = newSeries('Bare');
  bare.seasons[0].episodes = [newEpisode({ id: 'e1' })];
  const plain = packagedClips(cut, [], planForEpisode(bare, 'e1')!);
  assert.equal(plain.added, 0);
  assert.deepEqual(plain.clips, cut);
  assert.equal(packMediaItem({ kind: 'episode', seconds: 3 }), null);
});
