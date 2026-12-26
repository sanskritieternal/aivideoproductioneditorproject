import assert from 'node:assert/strict';
import { test } from 'node:test';
import { refreshStoryText } from './storyText.ts';

test('the old story so far is replaced and the owner text stays', () => {
  const beats = 'Goal: win\n\nStory so far:\nA died.';
  assert.equal(refreshStoryText(beats, 'A died.', 'A died.\nB left.'), 'Goal: win\n\nStory so far:\nA died.\nB left.');
});
test('nothing changes when it is the same, and a missing block is added', () => {
  assert.equal(refreshStoryText('x', 'a', 'a'), 'x');
  assert.equal(refreshStoryText('Goal: x', undefined, 'A died.'), 'Goal: x\n\nStory so far:\nA died.');
  assert.equal(refreshStoryText('Goal: x', 'A', undefined), 'Goal: x');
});
test('an edited block that is no longer there gets the new one added', () => {
  assert.equal(refreshStoryText('mine', 'old', 'new'), 'mine\n\nStory so far:\nnew');
});
