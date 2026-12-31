// Audit WP-34: a late AI answer must not undo what was done while it was thinking.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeLate } from './mergeLate.ts';
import { remapLinkedShotNumbers, remapPrevisShotNumbers, remapReviewShotLinks, sameShot } from '../services/shotLinks.ts';

test('only what the AI changed is written over the newest state', () => {
  const before = { name: 'set', assets: [{ id: 'a', x: 0, c: 'red' }, { id: 'b', x: 0, c: 'red' }] };
  const after = { name: 'set', assets: [{ id: 'a', x: 5, c: 'red' }, { id: 'n', x: 1, c: 'blue' }] };
  const latest = { name: 'renamed', assets: [{ id: 'a', x: 0, c: 'green' }, { id: 'b', x: 9, c: 'red' }, { id: 'mine', x: 2, c: 'red' }] };
  assert.deepEqual(mergeLate(before, after, latest), {
    name: 'renamed', assets: [{ id: 'a', x: 5, c: 'green' }, { id: 'mine', x: 2, c: 'red' }, { id: 'n', x: 1, c: 'blue' }],
  });
});

test('a shot score and a previs shot follow a renumbered shot', () => {
  const map = new Map([[2, 3]]);
  const review = remapReviewShotLinks({ directorFeedback: [{ id: 'f', scope: 'shot', targetId: '2', score: 4, note: '', createdAt: '' }] } as never, map);
  assert.equal(review.directorFeedback![0].targetId, '3');
  assert.equal(remapPrevisShotNumbers({ scenes: [{ shots: [{ shotNumber: 2 }] }] }, map).scenes![0].shots[0].shotNumber, 3);
});

test('camera plan links and a running job follow the shot, not its number', () => {
  const moved = remapLinkedShotNumbers({ stage: { shots: [{ storyboardShot: 3 }] } }, new Map([[3, 4]]));
  assert.equal(moved.stage.shots[0].storyboardShot, 4);
  const target = { shot: 2, shotId: 'b' };
  const after = [{ shot: 2, shotId: 'new' }, { shot: 3, shotId: 'b' }];
  assert.deepEqual(after.filter(sameShot(target, 2)).map((shot) => shot.shot), [3]);
  assert.deepEqual([{ shot: 2 }].filter(sameShot({}, 2)).length, 1);
});
