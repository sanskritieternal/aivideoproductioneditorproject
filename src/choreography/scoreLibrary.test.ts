import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveScore, deleteScore, listScores, getScoreText } from './scoreLibrary.ts';
import type { ChoreographyState } from './types.ts';

const emptyState: ChoreographyState = { scoreText: '' };

test('saveScore adds a new entry with id, name, scoreText and updatedAt', () => {
  const next = saveScore(emptyState, 'My score', 'entity hero 0 0 0');
  assert.equal(next.savedScores?.length, 1);
  const entry = next.savedScores![0];
  assert.equal(entry.name, 'My score');
  assert.equal(entry.scoreText, 'entity hero 0 0 0');
  assert.ok(entry.id);
  assert.ok(entry.updatedAt);
});

test('saveScore does not mutate the state it was given', () => {
  const before = { ...emptyState };
  saveScore(emptyState, 'My score', 'entity hero 0 0 0');
  assert.deepEqual(emptyState, before);
});

test('saveScore works when savedScores is absent (older state)', () => {
  const next = saveScore({ scoreText: 'x' }, 'A', 'text-a');
  assert.equal(next.savedScores?.length, 1);
});

test('saveScore with a name that already exists overwrites that entry in place', () => {
  const first = saveScore(emptyState, 'Same name', 'version 1');
  const firstId = first.savedScores![0].id;
  const second = saveScore(first, 'Same name', 'version 2');
  assert.equal(second.savedScores?.length, 1);
  assert.equal(second.savedScores![0].id, firstId);
  assert.equal(second.savedScores![0].scoreText, 'version 2');
});

test('saveScore with a different name adds a second entry', () => {
  const first = saveScore(emptyState, 'First', 'text-1');
  const second = saveScore(first, 'Second', 'text-2');
  assert.equal(second.savedScores?.length, 2);
});

test('saveScore defaults a blank name to "Untitled score"', () => {
  const next = saveScore(emptyState, '   ', 'text');
  assert.equal(next.savedScores![0].name, 'Untitled score');
});

test('saveScore gives different ids to entries with different names', () => {
  const first = saveScore(emptyState, 'First', 'text-1');
  const second = saveScore(first, 'Second', 'text-2');
  const ids = second.savedScores!.map((entry) => entry.id);
  assert.equal(new Set(ids).size, 2);
});

test('listScores returns id, name and updatedAt only, sorted newest first', async () => {
  const first = saveScore(emptyState, 'Oldest', 'text-1');
  await new Promise((resolve) => setTimeout(resolve, 5));
  const second = saveScore(first, 'Newest', 'text-2');
  const list = listScores(second);
  assert.equal(list.length, 2);
  assert.equal(list[0].name, 'Newest');
  assert.equal(list[1].name, 'Oldest');
  assert.ok(!('scoreText' in list[0]));
});

test('listScores on a state with no saved scores returns an empty list', () => {
  assert.deepEqual(listScores(emptyState), []);
});

test('deleteScore removes only the matching entry', () => {
  const first = saveScore(emptyState, 'First', 'text-1');
  const second = saveScore(first, 'Second', 'text-2');
  const idToDelete = second.savedScores!.find((entry) => entry.name === 'First')!.id;
  const after = deleteScore(second, idToDelete);
  assert.equal(after.savedScores?.length, 1);
  assert.equal(after.savedScores![0].name, 'Second');
});

test('deleteScore with an unknown id is a no-op', () => {
  const first = saveScore(emptyState, 'First', 'text-1');
  const after = deleteScore(first, 'does-not-exist');
  assert.equal(after.savedScores?.length, 1);
});

test('deleteScore on a state with no saved scores is a no-op', () => {
  const after = deleteScore(emptyState, 'anything');
  assert.deepEqual(after, emptyState);
});

test('getScoreText returns the text of an existing saved score', () => {
  const first = saveScore(emptyState, 'First', 'entity x 1 2 3');
  const id = first.savedScores![0].id;
  assert.equal(getScoreText(first, id), 'entity x 1 2 3');
});

test('getScoreText returns null for a missing id', () => {
  const first = saveScore(emptyState, 'First', 'text-1');
  assert.equal(getScoreText(first, 'missing'), null);
});

test('getScoreText returns null on a state with no saved scores', () => {
  assert.equal(getScoreText(emptyState, 'anything'), null);
});
