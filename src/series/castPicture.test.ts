import test from 'node:test';
import assert from 'node:assert/strict';
import { castPictureAspect, castPicturePrompt } from './castPicture.ts';
import { newMember } from './series.ts';

test('the picture words of a cast member: its own face or look, its fixed words and the series style, never the story facts (APP-1140)', () => {
  const maren = { ...newMember('character', 'Maren'), description: 'A 19-year-old keeper with dark braids', facts: 'Her mother is the lantern in the cart.' };
  maren.looks[0] = { ...maren.looks[0], clothes: 'weathered green cloak', hair: 'one dark braid' };
  const text = castPicturePrompt({ setup: { filmLook: 'Painterly storybook fantasy' } }, maren);
  assert.match(text, /Maren: A 19-year-old keeper with dark braids/);
  assert.match(text, /Fixed look: weathered green cloak; one dark braid/);
  assert.match(text, /Style: Painterly storybook fantasy/);
  assert.doesNotMatch(text, /lantern in the cart/);
  assert.match(text, /^Character reference picture/);
});

test('a place and a thing get their own kind of picture and shape; no style or look is not an empty phrase', () => {
  const pass = { ...newMember('place', 'Lantern Pass'), description: 'A foggy mountain pass' };
  const text = castPicturePrompt({}, pass);
  assert.match(text, /^Establishing reference picture of one place/);
  assert.doesNotMatch(text, /Style:|Fixed look:/);
  assert.equal(castPictureAspect('character'), '3:4');
  assert.equal(castPictureAspect('place'), '16:9');
  assert.equal(castPictureAspect('prop'), '1:1');
});
