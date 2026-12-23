import test from 'node:test';
import assert from 'node:assert/strict';
import { addToErrorLog, redactSecrets, ERROR_LOG_MAX, type ErrorLogEntry } from './errorLog.ts';

const entry = (over: Partial<ErrorLogEntry>): ErrorLogEntry => ({ id: 'a', time: 1000, source: 'image', reason: 'The server did not finish in time', ...over });

test('one failure reported by two layers is one entry with what both knew', () => {
  const list = addToErrorLog([entry({ model: 'm1' })], entry({ id: 'b', time: 2000, source: 'Storyboard', shot: '8.1', reason: 'Failed: The server did not finish in time' }));
  assert.equal(list.length, 1);
  assert.equal(list[0].shot, '8.1');
  assert.equal(list[0].source, 'Storyboard');
  assert.equal(list[0].model, 'm1');
  assert.equal(list[0].reason, 'The server did not finish in time');
});

test('another shot, or the same reason later, is its own entry, and the list is capped', () => {
  assert.equal(addToErrorLog([entry({ shot: '1.1' })], entry({ shot: '1.2' })).length, 2);
  assert.equal(addToErrorLog([entry({})], entry({ time: 200_000 })).length, 2);
  const full = Array.from({ length: ERROR_LOG_MAX }, (_, i) => entry({ id: String(i), time: 0, reason: `r${i}` }));
  assert.equal(addToErrorLog(full, entry({ time: 500_000 })).length, ERROR_LOG_MAX);
});

test('keys are removed', () => {
  const out = redactSecrets('Authorization: Bearer abcdef123456 at https://x.test/a?key=SECRETVALUE and sk-abcdefghijklmnopqrstuv');
  assert.ok(!/abcdef123456|SECRETVALUE|sk-abcdefgh/.test(out), out);
});
