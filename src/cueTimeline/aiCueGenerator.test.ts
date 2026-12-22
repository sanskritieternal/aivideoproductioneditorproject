import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateCuesFromScript, type AskTextModel } from './aiCueGenerator.ts';
import type { ScriptCue } from './types.ts';

const EXISTING: ScriptCue[] = [];

const stub = (impl: (prompt: string, schema: Record<string, unknown>) => Promise<string> | string): AskTextModel =>
  (async (prompt, schema) => impl(prompt, schema)) as AskTextModel;

test('rejects empty script text without calling the model', async () => {
  let called = false;
  const model = stub(() => { called = true; return '{"cues":[]}'; });
  const result = await generateCuesFromScript('   ', EXISTING, model);
  assert.equal(result.ok, false);
  assert.equal(called, false);
});

test('parses a clean JSON array answer', async () => {
  const model = stub(() => JSON.stringify([
    { label: 'Opening line', category: 'dialogue', quote: 'It was a dark night.' },
    { label: 'Wide shot', category: 'shot', quote: 'The town square, empty.' },
  ]));
  const result = await generateCuesFromScript('Some script text.', EXISTING, model);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.cues.length, 2);
    assert.equal(result.cues[0].label, 'Opening line');
    assert.equal(result.cues[0].category, 'dialogue');
    assert.equal(result.cues[0].startSec, 0);
    assert.equal(result.cues[0].endSec, 0);
  }
});

test('parses a JSON object with a cues array', async () => {
  const model = stub(() => JSON.stringify({ cues: [{ label: 'Cue A', quote: 'Some line.' }] }));
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.cues.length, 1);
});

test('parses JSON wrapped in a markdown code fence', async () => {
  const model = stub(() => '```json\n[{"label":"Fenced cue","quote":"A quoted line."}]\n```');
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.cues[0].label, 'Fenced cue');
});

test('parses JSON buried in surrounding prose', async () => {
  const model = stub(() => 'Sure, here are some cues:\n[{"label":"Prose cue","quote":"A line."}]\nHope this helps!');
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.cues[0].label, 'Prose cue');
});

test('skips malformed items but keeps valid ones', async () => {
  const model = stub(() => JSON.stringify([
    { label: 'Good cue', quote: 'A real quote.' },
    { label: 'Missing quote' },
    { quote: 'Missing label' },
    { label: 123, quote: 'Label is not a string' },
    null,
    'just a string',
    { label: 'Another good cue', quote: 'Another quote.', category: 'camera' },
  ]));
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.cues.length, 2);
    assert.equal(result.cues[0].label, 'Good cue');
    assert.equal(result.cues[1].category, 'camera');
  }
});

test('normalizes category case and drops an invalid category', async () => {
  const model = stub(() => JSON.stringify([
    { label: 'Cue one', quote: 'Quote one.', category: 'Dialogue' },
    { label: 'Cue two', quote: 'Quote two.', category: 'not-a-real-category' },
  ]));
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.cues[0].category, 'dialogue');
    assert.equal(result.cues[1].category, undefined);
  }
});

test('reports an error on an empty response', async () => {
  const model = stub(() => '');
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, false);
});

test('reports an error when the answer has no JSON at all', async () => {
  const model = stub(() => 'I cannot help with that right now.');
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, false);
});

test('reports an error when every item is malformed', async () => {
  const model = stub(() => JSON.stringify([{ label: 'No quote here' }, { quote: 'No label here' }]));
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, false);
});

test('reports the error message when the model call rejects', async () => {
  const model: AskTextModel = async () => { throw new Error('rate limited'); };
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.error, /rate limited/);
});

test('ignores any startSec/endSec the model tries to invent', async () => {
  const model = stub(() => JSON.stringify([{ label: 'Cue', quote: 'Quote.', startSec: 42, endSec: 99 }]));
  const result = await generateCuesFromScript('Script.', EXISTING, model);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.cues[0].startSec, 0);
    assert.equal(result.cues[0].endSec, 0);
  }
});

test('passes existing cue labels through to the prompt without erroring', async () => {
  const existing: ScriptCue[] = [{ id: '1', label: 'Already here', startSec: 0, endSec: 0 }];
  let seenPrompt = '';
  const model = stub((prompt) => { seenPrompt = prompt; return JSON.stringify([{ label: 'New cue', quote: 'Quote.' }]); });
  const result = await generateCuesFromScript('Script.', existing, model);
  assert.equal(result.ok, true);
  assert.match(seenPrompt, /Already here/);
});
