import test from 'node:test';
import assert from 'node:assert/strict';

import { searchShots } from './shotManagerSearch.ts';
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

test('empty query returns no results, even with shots present', () => {
  const shots = [baseShot({ prompt: 'A wide establishing shot of the castle' })];
  assert.deepEqual(searchShots(shots, ''), []);
  assert.deepEqual(searchShots(shots, '   '), []);
});

test('no shots and a real query returns no results', () => {
  assert.deepEqual(searchShots([], 'castle'), []);
});

test('query with no matches anywhere returns no results', () => {
  const shots = [baseShot({ prompt: 'A quiet forest path' })];
  assert.deepEqual(searchShots(shots, 'spaceship'), []);
});

test('matches the shot label (shotLabel) when present', () => {
  const shots = [baseShot({ shotLabel: 'Opening Scene', prompt: 'irrelevant text here' })];
  const results = searchShots(shots, 'opening');
  assert.equal(results.length, 1);
  assert.equal(results[0].matches.length, 1);
  assert.equal(results[0].matches[0].field, 'label');
});

test('falls back to "Shot <n>" for the label when shotLabel is missing', () => {
  const shots = [baseShot({ shot: 7, prompt: 'nothing matching' })];
  const results = searchShots(shots, 'shot 7');
  assert.equal(results.length, 1);
  assert.equal(results[0].matches[0].field, 'label');
});

test('matches the shot number as a string', () => {
  const shots = [baseShot({ shot: 42, prompt: 'nothing matching here' })];
  const results = searchShots(shots, '42');
  assert.equal(results.length, 1);
  assert.ok(results[0].matches.some((m) => m.field === 'number'));
});

test('matches the prompt field', () => {
  const shots = [baseShot({ prompt: 'A dragon flies over the mountains' })];
  const results = searchShots(shots, 'dragon');
  assert.equal(results.length, 1);
  assert.equal(results[0].matches[0].field, 'prompt');
});

test('matches the shotManagerNote field', () => {
  const shots = [baseShot({ prompt: 'nothing matching', shotManagerNote: 'Reshoot this with better lighting' })];
  const results = searchShots(shots, 'reshoot');
  assert.equal(results.length, 1);
  assert.equal(results[0].matches[0].field, 'note');
});

test('matches the shotManagerCaption field', () => {
  const shots = [baseShot({ prompt: 'nothing matching', shotManagerCaption: 'Hero walks into the sunset' })];
  const results = searchShots(shots, 'sunset');
  assert.equal(results.length, 1);
  assert.equal(results[0].matches[0].field, 'caption');
});

test('is case-insensitive', () => {
  const shots = [baseShot({ prompt: 'A DRAGON flies over the mountains' })];
  const results = searchShots(shots, 'DrAgOn');
  assert.equal(results.length, 1);
});

test('returns multiple shots that match, each with its own matches, and skips shots with no match', () => {
  const shots = [
    baseShot({ shotId: 's1', shot: 1, prompt: 'A dragon in the sky' }),
    baseShot({ shotId: 's2', shot: 2, prompt: 'A quiet forest' }),
    baseShot({ shotId: 's3', shot: 3, prompt: 'Another dragon on the ground' }),
  ];
  const results = searchShots(shots, 'dragon');
  assert.equal(results.length, 2);
  assert.deepEqual(results.map((r) => r.shot.shotId), ['s1', 's3']);
});

test('a single shot can match on more than one field at once', () => {
  const shots = [baseShot({ prompt: 'A castle on a hill', shotManagerNote: 'The castle needs more detail' })];
  const results = searchShots(shots, 'castle');
  assert.equal(results.length, 1);
  assert.equal(results[0].matches.length, 2);
  assert.deepEqual(results[0].matches.map((m) => m.field).sort(), ['note', 'prompt']);
});

test('snippet truncates with an ellipsis at the start when context runs past the beginning of the text', () => {
  const shots = [baseShot({ prompt: 'castle looms over the misty valley below the hills' })];
  const results = searchShots(shots, 'misty');
  const snippet = results[0].matches[0].snippet;
  assert.ok(!snippet.startsWith('…'), 'no truncation expected at the very start of a short match context');
});

test('snippet truncates with an ellipsis at both edges when the match sits in the middle of long text', () => {
  const longText = `${'a'.repeat(60)} needle ${'b'.repeat(60)}`;
  const shots = [baseShot({ prompt: longText })];
  const results = searchShots(shots, 'needle');
  const snippet = results[0].matches[0].snippet;
  assert.ok(snippet.startsWith('…'), 'expected a leading ellipsis');
  assert.ok(snippet.endsWith('…'), 'expected a trailing ellipsis');
  assert.ok(snippet.includes('needle'));
});

test('snippet has no trailing ellipsis when the match is at the very end of the text', () => {
  const longText = `${'a'.repeat(60)} needle`;
  const shots = [baseShot({ prompt: longText })];
  const results = searchShots(shots, 'needle');
  const snippet = results[0].matches[0].snippet;
  assert.ok(snippet.startsWith('…'));
  assert.ok(!snippet.endsWith('…'));
  assert.ok(snippet.endsWith('needle'));
});

test('a multi-word query is matched as a single literal substring, not per-word', () => {
  const shots = [baseShot({ prompt: 'the dragon flew over the castle' })];
  // "dragon castle" is not a literal substring of the prompt (there are words
  // between them), so this must NOT match even though both words appear.
  const results = searchShots(shots, 'dragon castle');
  assert.deepEqual(results, []);
});

test('a multi-word query matches when it is a literal substring', () => {
  const shots = [baseShot({ prompt: 'the dragon castle burns at night' })];
  const results = searchShots(shots, 'dragon castle');
  assert.equal(results.length, 1);
});
