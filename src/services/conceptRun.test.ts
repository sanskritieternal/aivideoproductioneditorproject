import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getConceptRun, runConcepts, stopConceptRun, stopConceptRunForOtherProject } from './conceptRun.ts';
import { createSlotPool } from './generationSlots.ts';

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

test('makes as many at once as the pool allows', async () => {
  let now = 0;
  let most = 0;
  await runConcepts({
    items: [1, 2, 3, 4, 5], nameOf: String, projectKey: 'a', pool: createSlotPool(() => 3),
    work: async () => { now += 1; most = Math.max(most, now); await tick(); now -= 1; },
  });
  assert.equal(most, 3);
  assert.equal(getConceptRun().running, false);
});

test('Stop starts no new item and a second run is refused while one is going', async () => {
  const made: number[] = [];
  const first = runConcepts({ items: [1, 2, 3], nameOf: String, projectKey: 'a', work: async (item) => { made.push(item); await tick(); stopConceptRun(); } });
  assert.equal(await runConcepts({ items: [9], nameOf: String, projectKey: 'a', work: async () => { made.push(9); } }), false);
  await first;
  assert.deepEqual(made, [1]);
});

test('opening another project stops the run; the same project does not', async () => {
  const made: number[] = [];
  await runConcepts({
    items: [1, 2, 3], nameOf: String, projectKey: 'a',
    work: async (item) => { made.push(item); stopConceptRunForOtherProject(item === 1 ? 'a' : 'b'); },
  });
  assert.deepEqual(made, [1, 2]);
});

test('too many at once is tried again; another failure is reported and the rest go on; a refused key ends the run', async () => {
  let tries = 0;
  const failed: number[] = [];
  const made: number[] = [];
  await runConcepts({
    items: [1, 2, 3, 4], nameOf: String, projectKey: 'a', retryWaitMs: 1,
    work: async (item) => {
      if (item === 1 && (tries += 1) === 1) throw new Error('HTTP 429 too many requests');
      if (item === 2) throw new Error('no picture');
      if (item === 3) throw new Error('403 PERMISSION_DENIED');
      made.push(item);
    },
    onError: (item, error) => { failed.push(item); return String(error).includes('403') ? 'stop' : undefined; },
  });
  assert.deepEqual(made, [1]);
  assert.deepEqual(failed, [2, 3]);
});
