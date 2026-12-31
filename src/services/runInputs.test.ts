// Plan 109: edits that make later steps stale hold those steps only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { staleInputs } from './runInputs.ts';

const base = {
  storyBible: { visualStyle: 'film' },
  references: [{ id: 'r1', name: 'Ravi', imageUrl: 'a' }],
  shotPrompts: [{ shotId: 's1', shot: 1, description: 'x', characters: ['Ravi'] }, { shotId: 's2', shot: 2, description: 'y' }, { shotId: 's3', shot: 3, description: 'z', videoUrl: 'v' }],
};

test('nothing edited: nothing held', () => {
  assert.deepEqual(staleInputs(base, structuredClone(base)).changes, []);
});

test('an edited shot and a changed reference hold only the shots that use them', () => {
  const now = structuredClone(base);
  now.references[0].imageUrl = 'b';
  now.shotPrompts[2].description = 'finished shots do not count';
  let stale = staleInputs(base, now);
  assert.deepEqual([stale.shots, stale.references, stale.everything], [['s1'], ['r1'], false]);
  now.shotPrompts[1].description = 'mine';
  stale = staleInputs(base, now);
  assert.deepEqual(stale.shots, ['s1', 's2']);
});

test('a style change holds everything', () => {
  assert.equal(staleInputs(base, { ...base, storyBible: { visualStyle: 'anime' } }).everything, true);
});
