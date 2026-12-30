// Audit WP-40 (F-0182, F-0384): cutting a clip keeps its animation and level, the same way in every editor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { interpolateKeyframes, sliceKeyframes } from './keyframes.ts';
import { splitClipAt as editSplit } from '../workspaces/edit-pro/editOps.ts';
import { splitClip as trimSplit } from '../workspaces/cut-pro/editOps.ts';
import { splitClipAt as soundSplit } from '../workspaces/sound-pro/editOps.ts';

const frames = [
  { id: 'a', time: 0, value: 1, property: 'scale' as const, easing: 'linear' as const },
  { id: 'b', time: 10, value: 2, property: 'scale' as const, easing: 'linear' as const },
];
const clip = { id: 'c', mediaId: 'm', trackId: 'v1', start: 0, end: 10, duration: 10, sourceIn: 0, sourceOut: 10, keyframes: frames };
const at = (list: typeof frames | undefined, time: number) => interpolateKeyframes(list, time, 0);

const halves = {
  edit: () => editSplit(clip, 5, 'd')!,
  trim: () => trimSplit(clip, 5, 'd')!,
  sound: () => soundSplit([clip], 'c', 5, 'd') as [typeof clip, typeof clip],
};

for (const [name, split] of Object.entries(halves)) {
  test(`${name}: a cut inside a change leaves both halves looking as before`, () => {
    const [left, right] = split();
    assert.equal(at(left.keyframes, 4), 1.4);
    assert.equal(at(left.keyframes, 5), 1.5);
    assert.equal(at(right.keyframes, 0), 1.5);
    assert.equal(at(right.keyframes, 1), 1.6);
    assert.equal(right.keyframes!.at(-1)!.time, 5);
  });
}

test('a part after the last keyframe keeps the last value, and a held value stays held', () => {
  const held = [{ ...frames[0], easing: 'hold' as const }, frames[1]];
  assert.equal(at(sliceKeyframes(held, 5), 2), 1);
  assert.equal(at(sliceKeyframes([frames[0]], 5), 2), 1);
  assert.equal(at(sliceKeyframes(held, 0, 5), 5), 1);
});

test('keyframes of different properties are cut each on their own', () => {
  const mixed = [...frames, { id: 'v', time: 1, value: 0.5, property: 'volume' as const, easing: 'linear' as const }];
  const right = sliceKeyframes(mixed, 5);
  assert.equal(at(right.filter((frame) => frame.property === ('volume' as string)) as typeof frames, 3), 0.5);
  assert.equal(at(right.filter((frame) => frame.property === 'scale') as typeof frames, 0), 1.5);
});
