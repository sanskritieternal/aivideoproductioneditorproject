// Audit WP-43: an earlier script or shot list can be compared and brought back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { diffScript, diffShots, readCopyName, restoredShots } from './versions.ts';
import type { ShotPrompt } from '../types';

const shot = (more: Partial<ShotPrompt>) => ({ shot: 1, shotId: 'a', description: 'old words', ...more }) as ShotPrompt;

test('the dated copies are read by their name', () => {
  const read = readCopyName('shot-list_2026-12-31T10-20-30.json');
  assert.equal(read?.kind, 'shot-list');
  assert.equal(read?.when.toISOString(), '2026-12-31T10:20:30.000Z');
  assert.equal(readCopyName('outfits_2026-12-31T10-20-30.json'), null);
});

test('a script comparison marks only what differs', () => {
  assert.deepEqual(diffScript('one\ntwo\nthree', 'one\nTWO\nthree').map((line) => line.change), ['same', 'removed', 'added', 'same']);
});

test('shots are matched by their id', () => {
  const changes = diffShots([shot({}), shot({ shot: 2, shotId: 'gone' })], [shot({ description: 'new words' }), shot({ shot: 3, shotId: 'new' })]);
  assert.deepEqual(changes.map((entry) => entry.change), ['changed', 'only in the version', 'only in the open list']);
});

test('restoring brings back the words and keeps the newer media, notes and takes', () => {
  const [back] = restoredShots(
    [shot({ imageUrl: 'file:///old.png', shotManagerNote: 'old note' })],
    [shot({ description: 'new words', imageUrl: 'file:///new.png', shotManagerNote: 'new note' })],
  );
  assert.equal(back.description, 'old words');
  assert.equal(back.imageUrl, 'file:///new.png');
  assert.deepEqual(back.imageVersions, ['file:///new.png', 'file:///old.png']);
  assert.equal(back.selectedVersionIndex, 0);
  assert.equal(back.shotManagerNote, 'new note');
});

test('a shot that was deleted comes back with its own media, without dead addresses', () => {
  const [back] = restoredShots([shot({ imageUrl: 'blob:x', videoUrl: 'file:///v.mp4' })], []);
  assert.equal(back.imageUrl, undefined);
  assert.equal(back.videoUrl, 'file:///v.mp4');
});

test('restoring asks inside the window, not underneath it', () => {
  assert.doesNotMatch(readFileSync(new URL('../components/VersionsButton.tsx', import.meta.url), 'utf8'), /confirmAction/);
});
