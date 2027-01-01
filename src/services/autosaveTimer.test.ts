// A delayed auto-save must save what is on screen when it fires. Holding the function from when the timer was set wrote
// older state over a newer save (seen with a background run adding frames to the open project, plan 109).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('no auto-save timer holds an old copy of the project', () => {
  const app = readFileSync(new URL('../hooks/useProjectFile.ts', import.meta.url), 'utf8');
  const timers = [...app.matchAll(/autosaveTimerRef\.current = window\.setTimeout\(\(\) => \{([\s\S]*?)\}, /g)].map((match) => match[1]);
  assert.ok(timers.length >= 2);
  for (const body of timers) {
    assert.match(body, /autosaveRetryRef\.current\?\.\(\)/);
    assert.doesNotMatch(body, /\brunAutoSave\(/);
  }
});
