import test from 'node:test';
import assert from 'node:assert/strict';
import { cartoonRun } from '../../scriptgen/cartoonFixture.ts';
import { customOf, withCustom, emptyCustom } from '../../scriptgen/extraBuilder.ts';
import { applyRunChange } from './runUpdate.ts';

const withText = (run: ReturnType<typeof cartoonRun>, id: string, text: string) => withCustom(run, id, { ...emptyCustom(), values: { Post: [text] } });

test('a change made from a function keeps what changed while a slow job ran (GEN-087)', () => {
  const started = cartoonRun();
  // A draft of extra A starts from `started`. Meanwhile extra B was saved.
  const newest = withText(started, 'extra-b', 'written while A was being drafted');
  // The old way: the answer is put on the copy the job began with, and B is gone.
  const stale = withText(started, 'extra-a', 'draft of A');
  assert.equal(customOf(stale, 'extra-b').values?.Post, undefined);
  // The new way: the answer is put on the newest run, and both stay.
  const fixed = applyRunChange(newest, (current) => withText(current, 'extra-a', 'draft of A'));
  assert.deepEqual(customOf(fixed!, 'extra-b').values?.Post, ['written while A was being drafted']);
  assert.deepEqual(customOf(fixed!, 'extra-a').values?.Post, ['draft of A']);
});

test('a plain run is used as it is, and a function change with no run open makes nothing', () => {
  const run = cartoonRun();
  assert.equal(applyRunChange(null, run), run);
  assert.equal(applyRunChange(null, (current) => current), null);
  assert.equal(applyRunChange(cartoonRun(), run), run);
});
