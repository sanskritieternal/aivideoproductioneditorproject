import test from 'node:test';
import assert from 'node:assert/strict';
import { beginShotRun, stopShotRun, isShotRunOpen, isShotStopRequested, getRunningShotKeys, shotRunKey, isShotStoppedError, subscribeShotRuns } from './shotRunControl.ts';
import { getSoleRunKey } from './shotRunKey.ts';
import { startTask, getTasks } from './taskCenter.ts';

test('a run is open until it ends, and Stop marks only that run', () => {
  const key = shotRunKey('video', 3);
  const run = beginShotRun(key);
  assert.equal(isShotRunOpen(key), true);
  assert.deepEqual(getRunningShotKeys(), [key]);
  assert.equal(run.isStopped(), false);
  assert.equal(stopShotRun(key), true);
  assert.equal(run.isStopped(), true);
  assert.equal(isShotStopRequested(key), true);
  assert.equal(run.signal.aborted, true);
  assert.equal(stopShotRun(key), false);
  run.end();
  assert.equal(isShotRunOpen(key), false);
  assert.deepEqual(getRunningShotKeys(), []);
});

test('throwIfStopped throws a stop error that is not a provider failure', () => {
  const run = beginShotRun(shotRunKey('image', 1));
  run.throwIfStopped();
  stopShotRun(run.key);
  assert.throws(() => run.throwIfStopped(), (error: unknown) => isShotStoppedError(error));
  run.end();
});

test('whenStopped resolves when Stop is pressed, so the caller stops waiting at once', async () => {
  const run = beginShotRun(shotRunKey('video', 5));
  let resolved = false;
  void run.whenStopped.then(() => { resolved = true; });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(resolved, false);
  stopShotRun(run.key);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(resolved, true);
  run.end();
});

test('a later run of the same shot is not stopped by an earlier Stop', () => {
  const key = shotRunKey('video', 7);
  const first = beginShotRun(key);
  stopShotRun(key);
  const second = beginShotRun(key);
  assert.equal(first.isStopped(), true);
  assert.equal(second.isStopped(), false);
  first.end(); // the replaced run ends: it must not close the second
  assert.equal(isShotRunOpen(key), true);
  second.end();
  assert.equal(isShotRunOpen(key), false);
});

test('a provider job is tied to a shot only while it is the single open run, and Stop aborts only that run\'s signal', () => {
  const a = beginShotRun(shotRunKey('video', 11));
  assert.equal(getSoleRunKey(), a.key);
  const b = beginShotRun(shotRunKey('video', 12));
  assert.equal(getSoleRunKey(), null);
  stopShotRun(a.key);
  assert.equal(a.signal.aborted, true);
  assert.equal(b.isStopped(), false);
  assert.equal(b.signal.aborted, false);
  a.end();
  assert.equal(getSoleRunKey(), b.key);
  b.end();
  assert.equal(getSoleRunKey(), null);
});

test('Stop cancels the provider job that was started while the shot was the only run', () => {
  const run = beginShotRun(shotRunKey('video', 21));
  let providerCancelled = 0;
  startTask({ label: 'fake video job', kind: 'video', cancel: () => { providerCancelled += 1; } });
  // A job started with no shot run open belongs to nobody and is left alone.
  run.end();
  let strayCancelled = 0;
  startTask({ label: 'stray job', kind: 'video', cancel: () => { strayCancelled += 1; } });
  const again = beginShotRun(shotRunKey('video', 22));
  stopShotRun(again.key);
  again.end();
  assert.equal(strayCancelled, 0);
  assert.equal(providerCancelled, 0);
  const tied = beginShotRun(shotRunKey('video', 23));
  startTask({ label: 'tied job', kind: 'video', cancel: () => { providerCancelled += 1; } });
  stopShotRun(tied.key);
  tied.end();
  assert.equal(providerCancelled, 1);
  assert.ok(getTasks().some((task) => task.label === 'tied job' && task.status === 'cancelled'));
});

test('listeners hear about runs starting, stopping and ending', () => {
  let heard = 0;
  const off = subscribeShotRuns(() => { heard += 1; });
  const run = beginShotRun(shotRunKey('image', 31));
  stopShotRun(run.key);
  run.end();
  off();
  assert.ok(heard >= 3);
});
