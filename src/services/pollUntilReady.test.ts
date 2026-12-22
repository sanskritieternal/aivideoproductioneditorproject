import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pollUntilReady } from './pollUntilReady.ts';

const immediateTick = () => Promise.resolve();

test('returns the value as soon as the getter has one', async () => {
  let calls = 0;
  const value = await pollUntilReady(() => { calls += 1; return calls >= 3 ? { ready: true } : null; }, immediateTick, 1000);
  assert.deepEqual(value, { ready: true });
  assert.equal(calls, 3);
});

test('returns a falsy-but-defined value too (0, "", false are not "ready")', async () => {
  let calls = 0;
  const value = await pollUntilReady(() => { calls += 1; return calls >= 2 ? 'ok' : ''; }, immediateTick, 1000);
  assert.equal(value, 'ok');
});

test('throws once the deadline passes, even if the getter never returns a value', async () => {
  const start = Date.now();
  await assert.rejects(
    () => pollUntilReady(() => null, () => new Promise((resolve) => setTimeout(resolve, 5)), 30),
    /Timed out waiting\./,
  );
  assert.ok(Date.now() - start >= 25, 'should have actually waited close to the timeout');
});

test('keeps polling past what a small fixed attempt count would allow, as long as time remains', async () => {
  // Regression for APP-966: a fixed 16-attempt loop was too short for a cold lazy-loaded
  // mount; this checks the wait is bounded by time, not by a hardcoded number of attempts.
  let calls = 0;
  const value = await pollUntilReady(() => { calls += 1; return calls > 16 ? 'mounted' : null; }, immediateTick, 5000);
  assert.equal(value, 'mounted');
  assert.ok(calls > 16);
});
