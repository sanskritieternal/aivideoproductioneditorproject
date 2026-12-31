import test from 'node:test';
import assert from 'node:assert/strict';
import { addMoodboardPictures, boardOf, moodboardPictures, removeMoodboardPictures, restoreMoodboardItems } from './moodboardBoard.ts';

const bible = (): any => ({ moodboard: [{ id: 'a', url: 'a.png' }, { id: 'b', url: 'b.png', label: 'Dusk' }],
  categorizedMoodboard: { categories: [{ id: 'uncategorized' }], items: [{ id: 'a', url: 'a-copy.png', categoryId: 'lighting' }, { id: 't', kind: 'text', text: 'mood', categoryId: 'lighting' }] } });

test('old pictures join the board once, without doubles, and the old list stays', () => {
  const first = bible();
  assert.deepEqual(moodboardPictures(first).map((p) => p.url), ['a-copy.png', 'b.png']);
  assert.equal(boardOf(first).items.at(-1)!.categoryId, 'uncategorized');
  assert.equal(first.moodboard.length, 2);
});

test('a picture removed from the board does not come back from the old list, and can be put back', () => {
  const before = bible();
  const { bible: after, removed } = removeMoodboardPictures(before, ['b']);
  assert.deepEqual(moodboardPictures(after).map((p) => p.id), ['a']);
  assert.deepEqual(moodboardPictures(restoreMoodboardItems(after, removed)).map((p) => p.id), ['a', 'b']);
});

test('clearing takes pictures only; notes stay; new pictures go to the board', () => {
  const cleared = removeMoodboardPictures(bible()).bible;
  assert.deepEqual(boardOf(cleared).items.map((i) => i.id), ['t']);
  const added = addMoodboardPictures(cleared, [{ id: 'c', url: 'c.png' }]);
  assert.deepEqual(moodboardPictures(added).map((p) => p.id), ['c']);
  assert.equal(added.moodboard!.length, 2);
});
