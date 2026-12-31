// Audit WP-44 (F-0124): a card of another film is copied with everything on it, never over one that is here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyCardFor, nameTaken } from './reuseCard.ts';
import type { ReferenceItem } from '../types';

const ravi = { id: 'r1', type: 'character', name: 'Ravi', imageUrl: 'file:///other/a.png', consistencyLocks: ['red scarf'], voiceType: 'man', outfits: [{ id: 'o1', name: 'Coat' }], isGeneratingAngles: true } as unknown as ReferenceItem;

test('the copy keeps outfits, voice, locks and pictures, under its own id', () => {
  const copy = copyCardFor([], ravi, 'new-id');
  assert.equal(copy.id, 'new-id');
  assert.equal(copy.name, 'Ravi');
  assert.deepEqual([copy.outfits, copy.voiceType, copy.consistencyLocks, copy.imageUrl], [ravi.outfits, 'man', ['red scarf'], 'file:///other/a.png']);
  assert.ok(!('isGeneratingAngles' in copy));
  copy.consistencyLocks!.push('x');
  assert.equal(ravi.consistencyLocks!.length, 1);
});

test('a name that is taken is noticed, and the copy gets a number', () => {
  const here = [{ ...ravi, name: 'ravi ' }, { ...ravi, name: 'Ravi (2)' }] as ReferenceItem[];
  assert.ok(nameTaken(here, ravi));
  assert.equal(copyCardFor(here, ravi, 'n').name, 'Ravi (3)');
});
