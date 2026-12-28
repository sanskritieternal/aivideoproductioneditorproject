import test from 'node:test';
import assert from 'node:assert/strict';
import { outputRunFolder } from './autonomousOutput.ts';

test('each run has its own folder inside Output, named by the time, so an earlier run is never mixed in (APP-1142)', () => {
  const first = outputRunFolder('F:/films/QA Realm/Output', new Date(2026, 11, 28, 15, 9, 5));
  const second = outputRunFolder('F:/films/QA Realm/Output/', new Date(2026, 11, 28, 16, 0, 0));
  assert.equal(first, 'F:/films/QA Realm/Output/run_2026-12-28_15-09-05');
  assert.equal(second, 'F:/films/QA Realm/Output/run_2026-12-28_16-00-00');
  assert.notEqual(first, second);
});
