import test from 'node:test';
import assert from 'node:assert/strict';
import { writeMotionPromptOrFallback } from './motionPromptFallback.ts';

const never = () => false;

test('a written motion prompt is used and trimmed', async () => {
  const r = await writeMotionPromptOrFallback(async () => '  slow push-in  ', 'shot text', never);
  assert.deepEqual(r, { text: 'slow push-in', fromFallback: false });
});

test('a failing writer falls back to the shot prompt and keeps the reason', async () => {
  const r = await writeMotionPromptOrFallback(async () => { throw new Error('Gemini says this API key has run out of quota'); }, '  A red boat on a lake ', never);
  assert.equal(r.text, 'A red boat on a lake');
  assert.equal(r.fromFallback, true);
  assert.match(r.reason!, /run out of quota/);
});

test('a stop is passed on, not turned into a fallback', async () => {
  const stop = new Error('stopped');
  await assert.rejects(writeMotionPromptOrFallback(async () => { throw stop; }, 'text', (e) => e === stop), /stopped/);
});

test('with no shot prompt to film from, the failure is passed on', async () => {
  await assert.rejects(writeMotionPromptOrFallback(async () => { throw new Error('quota'); }, '  ', never), /quota/);
  await assert.rejects(writeMotionPromptOrFallback(async () => { throw new Error('quota'); }, undefined, never), /quota/);
});
