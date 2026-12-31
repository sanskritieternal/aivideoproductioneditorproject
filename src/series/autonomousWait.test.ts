import test from 'node:test';
import assert from 'node:assert/strict';
import { heldReason, waitForAutonomousEnd, waitForBackgroundEnd } from './autonomousWait.ts';
import type { AutonomousQueueSnapshot } from '../services/autonomousQueue.ts';

const P = 'F:\\a\\ep1';
const snap = (status: AutonomousQueueSnapshot['status'], item: 'queued' | 'running' | 'needs-you' | 'done', extra: Partial<AutonomousQueueSnapshot> = {}, error?: string): AutonomousQueueSnapshot => ({ status, projects: [{ path: P, status: item, attempts: 1, ...(error ? { error } : {}) }], ...extra });
const noSleep = async () => {};

test('a project run held for the person is named, with or without the queue paused (APP-1149)', () => {
  assert.equal(heldReason('waiting for your OK before: Frames', null), 'waiting for your OK before: Frames');
  assert.equal(heldReason(null, snap('paused', 'running', { pauseReason: 'The key is out of credit.' })), 'The key is out of credit.');
  assert.equal(heldReason(null, snap('paused', 'running')), 'The autonomous run is paused.');
  assert.equal(heldReason(null, snap('running', 'running')), null);
  assert.equal(heldReason(null, snap('paused', 'running'), ['F:\\other']), null, 'a queue paused for other projects does not hold this one');
});

test('the Season run keeps waiting while the project run is held, then goes on when it is resumed (APP-1149)', async () => {
  const steps: Array<ReturnType<typeof readOne>> = [];
  const readOne = (hold: string | null, snapshot: AutonomousQueueSnapshot) => ({ hold, snapshot });
  steps.push(readOne(null, snap('running', 'running')));
  steps.push(readOne('waiting for your OK before: Clips', snap('running', 'running')));
  steps.push(readOne('waiting for your OK before: Clips', snap('running', 'running')));
  steps.push(readOne(null, snap('running', 'running')));
  steps.push(readOne(null, snap('finished', 'done')));
  let at = 0;
  const result = await waitForAutonomousEnd([P], () => steps[Math.min(at++, steps.length - 1)], noSleep);
  assert.deepEqual(result, { ok: true });
  assert.ok(at >= 5, 'it read every state, including both held ones, before ending');
});

test('held time does not count against the time limit', async () => {
  let at = 0;
  const result = await waitForAutonomousEnd([P], () => (at++ < 50 ? { hold: 'waiting for your OK before: Clips', snapshot: snap('running', 'running') } : { hold: null, snapshot: snap('finished', 'done') }), noSleep, { maxSeconds: 3 });
  assert.deepEqual(result, { ok: true });
});

test('a project that needs the person ends the wait with its own message', async () => {
  const result = await waitForAutonomousEnd([P], () => ({ hold: null, snapshot: snap('finished', 'needs-you', {}, 'A clip was refused.') }), noSleep);
  assert.deepEqual(result, { ok: false, message: 'A clip was refused.' });
});

test('Stop on the queue ends the wait', async () => {
  const result = await waitForAutonomousEnd([P], () => ({ hold: null, snapshot: snap('stopped', 'running') }), noSleep);
  assert.deepEqual(result, { ok: false, message: 'The autonomous run was stopped.' });
});

test('a project that never shows up in the queue ends the wait after the grace time', async () => {
  const result = await waitForAutonomousEnd([P], () => ({ hold: null, snapshot: null }), noSleep, { startGrace: 3 });
  assert.equal(result.ok, false);
  assert.match(result.message ?? '', /did not start/);
});

test('a run that never ends stops at the time limit', async () => {
  const result = await waitForAutonomousEnd([P], () => ({ hold: null, snapshot: snap('running', 'running') }), noSleep, { maxSeconds: 5 });
  assert.deepEqual(result, { ok: false, message: 'The autonomous run took too long.' });
});

test('a background run is waited for while it is held, and an earlier finished run does not count', async () => {
  const run = (runId: string, status: string) => ({ runId, type: 'autonomous', projectPath: '/e1', status });
  const states = [[run('old', 'finished')], [run('old', 'finished'), run('new', 'needs-you')], [run('new', 'running')], [run('new', 'finished')]];
  let at = -1;
  const result = await waitForBackgroundEnd(['/e1'], new Set(['old']), async () => states[at], (a, b) => a === b, async () => { at += 1; });
  assert.deepEqual(result, { ok: true });
  assert.equal(at, 3);
});
