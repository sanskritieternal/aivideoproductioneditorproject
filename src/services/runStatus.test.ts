import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsNoLimitConfirm, runLocksGenerate, runState } from './runStatus.ts';

test('a held or paused run reads as waiting, a working one as running', () => {
  assert.equal(runState('running'), 'running');
  assert.equal(runState('pausing'), 'running');
  assert.equal(runState('running', 'A picture was refused'), 'waiting');
  assert.equal(runState('pausing', 'A picture was refused'), 'waiting');
  assert.equal(runState('paused'), 'waiting');
  assert.equal(runState('done'), null);
  assert.equal(runState(undefined), null);
});

test('a held run releases the Generate lock', () => {
  assert.equal(runLocksGenerate('running', false), true);
  assert.equal(runLocksGenerate('pausing', false), true);
  assert.equal(runLocksGenerate('running', true), false);
  assert.equal(runLocksGenerate('paused', false), false);
});

test('Autonomous with Pause Never and no limit asks first', () => {
  assert.equal(needsNoLimitConfirm('autonomous', 'never', 0), true);
  assert.equal(needsNoLimitConfirm('autonomous', 'never', Number.NaN), true);
  assert.equal(needsNoLimitConfirm('autonomous', 'never', 5), false);
  assert.equal(needsNoLimitConfirm('autonomous', 'each', 0), false);
  assert.equal(needsNoLimitConfirm('manual', 'never', 0), false);
});
