import test from 'node:test';
import assert from 'node:assert/strict';
import { castReferencesForShot } from './castReferences.ts';

const ref = (name: string, type: 'character' | 'environment' | 'product' | 'prop', imageUrl: string | null = `file:///${name}.png`) => ({ name, type, imageUrl });
const refs = [ref('Pip', 'character'), ref("Pip's Mum", 'character'), ref('Dr. Grumbleton', 'character'), ref('Secret Lair', 'environment'), ref('Foam Gun', 'prop'), ref('Mayor', 'character', null)];

test('characters come first, then the location, then props, matched by exact name', () => {
  const picked = castReferencesForShot(refs, { characters: ['Pip', 'Dr. Grumbleton'], environment: 'Secret Lair', products: ['Foam Gun'] }, 5);
  assert.deepEqual(picked.map((r) => r.name), ['Pip', 'Dr. Grumbleton', 'Secret Lair', 'Foam Gun']);
});

test('a name that only starts the same does not match, and a reference with no picture is skipped', () => {
  const picked = castReferencesForShot(refs, { characters: ['Mayor', 'Pip'], environment: '', products: [] });
  assert.deepEqual(picked.map((r) => r.name), ['Pip']);
});

test('the limit keeps the characters, not the props', () => {
  const picked = castReferencesForShot(refs, { characters: ['Pip', 'Dr. Grumbleton'], environment: 'Secret Lair', products: ['Foam Gun'] }, 2);
  assert.deepEqual(picked.map((r) => r.name), ['Pip', 'Dr. Grumbleton']);
});

test('a shot that names nobody gets nothing, and a person listed twice counts once', () => {
  assert.deepEqual(castReferencesForShot(refs, { characters: [], environment: undefined, products: undefined }), []);
  assert.equal(castReferencesForShot(refs, { characters: ['Pip', 'pip'] }).length, 1);
});
