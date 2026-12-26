import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScriptMinutes, scriptMinutesInstruction, scriptWordTarget } from './scriptMinutes.ts';

test('minutes are read from what was typed and kept in range', () => {
  assert.equal(parseScriptMinutes('12'), 12);
  assert.equal(parseScriptMinutes(' 7.6 '), 8);
  assert.equal(parseScriptMinutes('2,5'), 3);
  for (const bad of ['', 'abc', '0', '-3', '181', null, undefined]) assert.equal(parseScriptMinutes(bad), null, String(bad));
});

test('the writer is told the minutes and a word target', () => {
  assert.equal(scriptWordTarget(20), 3000);
  assert.match(scriptMinutesInstruction(1), /about 1 minute of screen time: about 150 words/);
  assert.match(scriptMinutesInstruction(45), /45 minutes.*6750 words/);
});
