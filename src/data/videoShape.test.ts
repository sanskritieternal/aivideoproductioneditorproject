import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chainKey, shapeFor, SEEDANCE_SHAPES, WAN_SHAPES } from './videoShape.ts';

const hook = readFileSync(new URL('../workspaces/project-hub/useShotVideoGeneration.ts', import.meta.url), 'utf8');
const page = readFileSync(new URL('../workspaces/VideoGenerationWorkspace.tsx', import.meta.url), 'utf8');

test('a vertical project asks for vertical clips (audit F-0104)', () => {
  assert.equal(shapeFor('9:16', WAN_SHAPES), '9:16');
  assert.equal(shapeFor('2:3', WAN_SHAPES), '9:16');
  assert.equal(shapeFor('21:9', SEEDANCE_SHAPES), '21:9');
  assert.equal(shapeFor(undefined, WAN_SHAPES), '16:9');
  assert.doesNotMatch(hook, /aspectRatio: '16:9',/);
});

test('later parts of a long shot do not repeat the line, only the last gets the end frame, and finished parts are kept (audit F-0059, F-0060)', () => {
  assert.match(hook, /voiceoverText: '', voiceoverUrl: undefined/);
  assert.match(hook, /segment\.index < options\.segment\.count - 1 \? \{ endFrameUrl: undefined \}/);
  assert.match(hook, /chainParts/);
  assert.notEqual(chainKey('m', [8, 4], 'a', ''), chainKey('m', [8, 4], 'b', ''));
});

test('element pictures a built-in Veo model cannot take stop the run before anything is sent (audit F-0105)', () => {
  assert.doesNotMatch(page, /reference \|\| veoElementReferences\[0\]/);
  assert.match(page, /cannot take element reference pictures/);
});
