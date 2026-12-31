// Plan 109: the Runs page offers only what makes sense for a run's state.
import test from 'node:test';
import assert from 'node:assert/strict';
import { autonomousStates, runActions, runProgress, runTitle, type RunView } from './runView.ts';

const run = (status: string, ...jobs: string[]): RunView => ({ runId: 'r', projectPath: 'C:\\Films\\Kites\\', projectName: '', type: 'filming', status, createdAt: 0, jobs: jobs.map((state, i) => ({ jobId: `${i}`, itemId: `${i}`, label: `${i}`, status: state, attempts: 1 })) });

test('a paused Autonomous run shows as held, so the list offers Release and no old waiting reason', () => {
  const paused = { ...run('paused', 'waiting'), type: 'autonomous', waitingReason: 'Waiting for a free autonomous place (1 in use).' };
  const view = autonomousStates([paused]);
  assert.deepEqual(view.states[paused.projectPath], { status: 'queued', held: true });
  assert.equal(view.status, 'paused');
  assert.equal(view.waitingReason, undefined);
});

test('buttons follow the state; an unknown outcome is its own retry', () => {
  assert.deepEqual(runActions(run('running', 'submitting')), { pause: true, next: false, resume: false, cancel: true, retry: false, retryUnknown: false, remove: false });
  assert.deepEqual(runActions(run('interrupted', 'unknown')), { pause: false, next: false, resume: true, cancel: true, retry: false, retryUnknown: true, remove: true });
  assert.equal(runActions(run('finished', 'failed', 'applied')).retry, true);
  assert.equal(runProgress(run('running', 'applied', 'submitted', 'failed')), '1 of 3 done · 1 in progress · 1 failed');
  assert.equal(runTitle(run('running')), 'Kites · Filming');
});
