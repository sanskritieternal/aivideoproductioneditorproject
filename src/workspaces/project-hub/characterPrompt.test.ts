// Audit WP-40 (F-0407): every way of drawing a character asks for the same pose, framing and clothes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the card redraw, the batch and the agent use the character builder', () => {
  assert.match(read('./useConceptPhase.ts'), /const basePrompt = reference\.type === 'character'\s+\? composeCharacterBaseReferencePrompt\(/);
});

test('only the card\'s own Generate may ask for the base layer', () => {
  assert.match(read('./useConceptPhase.ts'), /baseLayer: options\?\.characterBase \? undefined : false/);
  assert.match(read('./referencePrompts.ts'), /const mode = opts\?\.baseLayer === false \? 'outfit' : resolveBaseReferenceMode\(reference\);/);
});
