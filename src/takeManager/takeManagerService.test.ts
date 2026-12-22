import test from 'node:test';
import assert from 'node:assert/strict';

import { archiveTake, reorderTakes, restoreTake, selectTake, takeCount } from './takeManagerService.ts';
import type { ShotPrompt } from '../types.ts';

const baseShot = (overrides: Partial<ShotPrompt> = {}): ShotPrompt => ({
  shot: 1,
  shotId: 'shot-1',
  prompt: 'A test shot',
  description: 'desc',
  characters: [],
  environment: null,
  ...overrides,
});

const deepFreeze = <T,>(value: T): T => {
  if (value && typeof value === 'object') {
    Object.values(value as Record<string, unknown>).forEach((v) => deepFreeze(v));
    Object.freeze(value);
  }
  return value;
};

test('takeCount returns 0 for an undefined array', () => {
  const shot = baseShot();
  assert.equal(takeCount(shot, 'image'), 0);
  assert.equal(takeCount(shot, 'video'), 0);
});

test('takeCount returns the live array length', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c'], videoVersions: ['x'] });
  assert.equal(takeCount(shot, 'image'), 3);
  assert.equal(takeCount(shot, 'video'), 1);
});

test('reorderTakes moving the selected item: selection follows it', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c'], selectedVersionIndex: 2 });
  const next = reorderTakes(shot, 'image', 2, 0);
  assert.deepEqual(next.imageVersions, ['c', 'a', 'b']);
  assert.equal(next.selectedVersionIndex, 0);
});

test('reorderTakes moving a non-selected item forward: selection shifts down when it sits inside the moved span', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c', 'd', 'e'], selectedVersionIndex: 2 });
  const next = reorderTakes(shot, 'image', 0, 3);
  assert.deepEqual(next.imageVersions, ['b', 'c', 'd', 'a', 'e']);
  // c (originally index 2) should now be at index 1
  assert.equal(next.imageVersions?.[next.selectedVersionIndex as number], 'c');
  assert.equal(next.selectedVersionIndex, 1);
});

test('reorderTakes moving a non-selected item backward: selection shifts up when the moved item passes it', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c', 'd', 'e'], selectedVersionIndex: 3 });
  const next = reorderTakes(shot, 'image', 4, 1);
  assert.deepEqual(next.imageVersions, ['a', 'e', 'b', 'c', 'd']);
  assert.equal(next.imageVersions?.[next.selectedVersionIndex as number], 'd');
  assert.equal(next.selectedVersionIndex, 4);
});

test('reorderTakes leaves an unset selection unset, and clamps out-of-range indices without throwing', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c'] });
  const next = reorderTakes(shot, 'image', -5, 999);
  assert.equal(next.selectedVersionIndex, undefined);
  assert.equal(next.imageVersions?.length, 3);
});

test('reorderTakes on video takes operates independently of image takes', () => {
  const shot = baseShot({ videoVersions: ['v1', 'v2', 'v3'], selectedVideoIndex: 1, imageVersions: ['a'], selectedVersionIndex: 0 });
  const next = reorderTakes(shot, 'video', 1, 2);
  assert.deepEqual(next.videoVersions, ['v1', 'v3', 'v2']);
  assert.equal(next.selectedVideoIndex, 2);
  assert.deepEqual(next.imageVersions, ['a']);
  assert.equal(next.selectedVersionIndex, 0);
});

test('reorderTakes does not mutate the input shot', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c'], selectedVersionIndex: 2 });
  const frozen = deepFreeze(JSON.parse(JSON.stringify(shot)));
  reorderTakes(shot, 'image', 2, 0);
  assert.deepEqual(shot, frozen);
});

test('archiveTake on the selected item falls back to index 0 of the remaining array', () => {
  const shot = baseShot({ imageUrl: 'b', imageVersions: ['a', 'b', 'c'], selectedVersionIndex: 1 });
  const next = archiveTake(shot, 'image', 1);
  assert.deepEqual(next.imageVersions, ['a', 'c']);
  assert.deepEqual(next.archivedImageVersions, ['b']);
  assert.equal(next.selectedVersionIndex, 0);
  assert.equal(next.imageUrl, 'a');
});

test('archiveTake on a non-selected item shifts the selection index down when needed', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c'], selectedVersionIndex: 2 });
  const next = archiveTake(shot, 'image', 0);
  assert.deepEqual(next.imageVersions, ['b', 'c']);
  assert.deepEqual(next.archivedImageVersions, ['a']);
  assert.equal(next.selectedVersionIndex, 1);
});

test('archiveTake on a non-selected item after the selection leaves the selection index unchanged', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c'], selectedVersionIndex: 0 });
  const next = archiveTake(shot, 'image', 2);
  assert.deepEqual(next.imageVersions, ['a', 'b']);
  assert.equal(next.selectedVersionIndex, 0);
});

test('archiveTake emptying the array leaves selection undefined', () => {
  const shot = baseShot({ imageUrl: 'only', imageVersions: ['only'], selectedVersionIndex: 0 });
  const next = archiveTake(shot, 'image', 0);
  assert.deepEqual(next.imageVersions, []);
  assert.deepEqual(next.archivedImageVersions, ['only']);
  assert.equal(next.selectedVersionIndex, undefined);
  assert.equal(next.imageUrl, undefined);
});

test('archiveTake appends to an existing archive array and works for video takes', () => {
  const shot = baseShot({ videoUrl: 'v2', videoVersions: ['v1', 'v2'], archivedVideoVersions: ['old'], selectedVideoIndex: 1 });
  const next = archiveTake(shot, 'video', 1);
  assert.deepEqual(next.videoVersions, ['v1']);
  assert.deepEqual(next.archivedVideoVersions, ['old', 'v2']);
  assert.equal(next.selectedVideoIndex, 0);
  assert.equal(next.videoUrl, 'v1');
});

test('archiveTake on a non-selected take also keeps videoUrl pointed at the still-selected one', () => {
  const shot = baseShot({ videoUrl: 'a', videoVersions: ['a', 'b', 'c'], selectedVideoIndex: 0 });
  const next = archiveTake(shot, 'video', 2);
  assert.deepEqual(next.videoVersions, ['a', 'b']);
  assert.equal(next.selectedVideoIndex, 0);
  assert.equal(next.videoUrl, 'a');
});

test('archiveTake does not mutate the input shot', () => {
  const shot = baseShot({ imageVersions: ['a', 'b', 'c'], archivedImageVersions: ['z'], selectedVersionIndex: 1 });
  const frozen = deepFreeze(JSON.parse(JSON.stringify(shot)));
  archiveTake(shot, 'image', 1);
  assert.deepEqual(shot, frozen);
});

test('restoreTake moves an archived item back to the end of the live array, leaving the current selection alone', () => {
  const shot = baseShot({ imageUrl: 'a', imageVersions: ['a'], selectedVersionIndex: 0, archivedImageVersions: ['b', 'c'] });
  const next = restoreTake(shot, 'image', 0);
  assert.deepEqual(next.imageVersions, ['a', 'b']);
  assert.deepEqual(next.archivedImageVersions, ['c']);
  assert.equal(next.selectedVersionIndex, 0);
  assert.equal(next.imageUrl, 'a');
});

test('restoreTake on an empty archive array is a no-op copy', () => {
  const shot = baseShot({ imageVersions: ['a'] });
  const next = restoreTake(shot, 'image', 0);
  assert.deepEqual(next.imageVersions, ['a']);
  assert.equal(next.archivedImageVersions, undefined);
});

test('restoreTake works for video takes, creates the live array if missing, and selects the restored take', () => {
  const shot = baseShot({ archivedVideoVersions: ['v1'] });
  const next = restoreTake(shot, 'video', 0);
  assert.deepEqual(next.videoVersions, ['v1']);
  assert.deepEqual(next.archivedVideoVersions, []);
  assert.equal(next.selectedVideoIndex, 0);
  assert.equal(next.videoUrl, 'v1');
});

test('selectTake sets the selected index, and the canonical url, when in range', () => {
  const shot = baseShot({ imageUrl: 'a', imageVersions: ['a', 'b', 'c'] });
  const next = selectTake(shot, 'image', 2);
  assert.equal(next.selectedVersionIndex, 2);
  assert.equal(next.imageUrl, 'c');
});

test('selectTake with an out-of-range index leaves selection and the canonical url unset', () => {
  const shot = baseShot({ imageUrl: 'b', imageVersions: ['a', 'b', 'c'], selectedVersionIndex: 1 });
  const next = selectTake(shot, 'image', 99);
  assert.equal(next.selectedVersionIndex, undefined);
  assert.equal(next.imageUrl, undefined);
  const negative = selectTake(shot, 'image', -1);
  assert.equal(negative.selectedVersionIndex, undefined);
  assert.equal(negative.imageUrl, undefined);
});

test('selectTake on an empty/undefined array leaves selection unset', () => {
  const shot = baseShot();
  const next = selectTake(shot, 'video', 0);
  assert.equal(next.selectedVideoIndex, undefined);
  assert.equal(next.videoUrl, undefined);
});

test('selectTake updates only the chosen kind\'s canonical url, not the other kind\'s', () => {
  const shot = baseShot({ imageUrl: 'pic-a', imageVersions: ['pic-a', 'pic-b'], videoUrl: 'clip-a', videoVersions: ['clip-a', 'clip-b'] });
  const next = selectTake(shot, 'video', 1);
  assert.equal(next.videoUrl, 'clip-b');
  assert.equal(next.imageUrl, 'pic-a');
});
