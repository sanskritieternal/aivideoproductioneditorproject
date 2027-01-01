import test from 'node:test';
import assert from 'node:assert/strict';
import { trimClip, type EditClip } from './editOps.ts';

test('trimming the start of a clip on the Sound page shifts and slices keyframes (APP-1262)', () => {
  const clip: EditClip = {
    id: 'c1',
    mediaId: 'm1',
    trackId: 'a1',
    start: 2,
    end: 8,
    duration: 6,
    speed: 1,
    sourceIn: 2,
    sourceOut: 8,
    keyframes: [
      { id: 'k1', time: 0, value: 0, property: 'volume' },
      { id: 'k2', time: 4, value: 1, property: 'volume' },
    ],
  };

  // Trim inward by 2s (start 2 -> 4, sourceIn 2 -> 4): value at cut (0.5) becomes t=0, k2 shifts from 4 -> 2.
  const trimmedIn = trimClip([clip], 'c1', 'start', 4, 'slip', 0, 20)[0];
  assert.equal(trimmedIn.start, 4);
  assert.equal(trimmedIn.sourceIn, 4);
  assert.ok(trimmedIn.keyframes && trimmedIn.keyframes.length === 2);
  assert.equal(trimmedIn.keyframes[0].time, 0);
  assert.equal(trimmedIn.keyframes[0].value, 0.5);
  assert.equal(trimmedIn.keyframes[1].time, 2);
  assert.equal(trimmedIn.keyframes[1].value, 1);

  // Trim outward by 1s (start 2 -> 1, sourceIn 2 -> 1): keyframes shift right by +1s so they stay on the same source frames.
  const trimmedOut = trimClip([clip], 'c1', 'start', 1, 'slip', 0, 20)[0];
  assert.equal(trimmedOut.start, 1);
  assert.equal(trimmedOut.sourceIn, 1);
  assert.deepEqual(trimmedOut.keyframes?.map((k) => [k.time, k.value]), [[1, 0], [5, 1]]);
});

test('trimming the start in shuffle mode keeps clip start and shifts keyframes (APP-1262)', () => {
  const clip: EditClip = {
    id: 'c1',
    mediaId: 'm1',
    trackId: 'a1',
    start: 0,
    end: 6,
    duration: 6,
    speed: 1,
    sourceIn: 0,
    sourceOut: 6,
    keyframes: [{ id: 'k1', time: 3, value: 0.8, property: 'volume' }],
  };
  const trimmed = trimClip([clip], 'c1', 'start', 1, 'shuffle', 0, 20)[0];
  assert.equal(trimmed.start, 0);
  assert.equal(trimmed.end, 5);
  assert.equal(trimmed.sourceIn, 1);
  assert.equal(trimmed.keyframes?.[0].time, 2);
  assert.equal(trimmed.keyframes?.[0].value, 0.8);
});
