import test from 'node:test';
import assert from 'node:assert/strict';
import { depthSpeedHint } from './depthNode.ts';

const comp = (seconds: number, fps = 24) => ({ fps, durationSeconds: seconds });

test('a long clip with Every frame says what it costs and what to change', () => {
  const hint = depthSpeedHint({ mode: 'frame', resolution: '518' }, comp(8), 15000);
  assert.match(hint, /192 frames/);
  assert.match(hint, /48 min/);
  assert.match(hint, /"Once"/);
  assert.match(hint, /Resolution 364/);
});

test('no hint for the Once mode, the gradient engine or a short clip', () => {
  assert.equal(depthSpeedHint({ mode: 'still' }, comp(8), 15000), '');
  assert.equal(depthSpeedHint({ engine: 'gradient', mode: 'frame' }, comp(8), 15000), '');
  assert.equal(depthSpeedHint({ mode: 'frame' }, comp(1), 15000), '');
});

test('the measured time per frame is used when there is one, and 364 is not suggested twice', () => {
  const hint = depthSpeedHint({ mode: 'frame', resolution: '364' }, comp(4), 5000);
  assert.match(hint, /96 frames/);
  assert.match(hint, /8 min/);
  assert.doesNotMatch(hint, /Resolution 364/);
});
