// Plan 109: the scheduler with a stand-in worker (no provider is called).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createRunStore } = require('./run-store');
const { createRunEngine } = require('./run-engine');

const settle = () => new Promise((resolve) => setImmediate(resolve));
const flush = async () => { for (let i = 0; i < 20; i += 1) await settle(); };

/** A worker whose requests stay open until the test answers them. */
const setup = (extra = {}) => {
  const sent = [];
  const cancelled = [];
  const applied = [];
  const store = extra.store || createRunStore(fs.mkdtempSync(path.join(os.tmpdir(), 'engine-')));
  const engine = createRunEngine({
    store,
    worker: (run) => ({
      execute: (job) => new Promise((resolve, reject) => sent.push({ run, job, project: run.projectId, item: job.itemId, done: (result = { ok: true, outputs: [`${run.projectId}/${job.itemId}`] }) => resolve(result), crash: () => reject(new Error('worker gone')) })),
      cancel: (job) => cancelled.push(job.itemId),
      close: () => {},
    }),
    apply: async (run, job) => { applied.push({ project: run.projectId, item: job.itemId, outputs: job.outputs }); return {}; },
    lanes: () => extra.lanes ?? 2,
    permit: extra.permit,
  });
  const start = (projectId, items, more = {}) => engine.start({ projectId, projectPath: `/${projectId}`, type: 'filming', items: items.map((item) => (typeof item === 'string' ? { itemId: item } : item)), ...more });
  return { engine, store, sent, cancelled, applied, start };
};
const names = (sent) => sent.map((entry) => `${entry.project}:${entry.item}`);

test('two projects share the provider places and take turns; every result goes to its own project', async () => {
  const t = setup({ lanes: 2 });
  t.start('a', ['1', '2', '3']);
  t.start('b', ['1', '2']);
  await flush();
  assert.equal(t.sent.length, 2);
  assert.match(t.engine.list().find((run) => run.waitingReason)?.waitingReason || '', /free video place/);
  for (let i = 0; i < 5; i += 1) { t.sent[i].done(); await flush(); }
  assert.equal(t.sent.length, 5);
  assert.ok(names(t.sent).slice(0, 4).includes('b:1'), 'the second project did not wait for all of the first');
  assert.ok(t.applied.every((entry) => entry.outputs[0].startsWith(`${entry.project}/`)));
  assert.deepEqual(t.engine.list().map((run) => run.status), ['finished', 'finished']);
});

test('a chained shot waits for the clip before it and records which one it used', async () => {
  const t = setup();
  const run = t.start('a', ['1', { itemId: '2', dependsOn: '1' }]);
  await flush();
  assert.deepEqual(names(t.sent), ['a:1']);
  t.sent[0].done();
  await flush();
  assert.deepEqual(names(t.sent), ['a:1', 'a:2']);
  assert.equal(t.store.get(run.runId).jobs[1].upstreamOutput, 'a/1');
});

test('a failed upstream blocks the chain; retry redoes only what did not succeed', async () => {
  const t = setup();
  const run = t.start('a', ['0', '1', { itemId: '2', dependsOn: '1' }]);
  await flush();
  t.sent[0].done();
  t.sent[1].done({ ok: false, error: 'refused' });
  await flush();
  assert.deepEqual(t.store.get(run.runId).jobs.map((job) => job.status), ['applied', 'failed', 'blocked']);
  assert.equal(t.store.get(run.runId).status, 'finished');
  t.engine.retry(run.runId);
  await flush();
  assert.deepEqual(names(t.sent), ['a:0', 'a:1', 'a:1']);
});

test('pause sends nothing new and lets sent work finish; resume goes on', async () => {
  const t = setup({ lanes: 1 });
  const run = t.start('a', ['1', '2']);
  await flush();
  t.engine.pause(run.runId);
  assert.equal(t.store.get(run.runId).status, 'pausing');
  t.sent[0].done();
  await flush();
  assert.equal(t.store.get(run.runId).status, 'paused');
  assert.equal(t.sent.length, 1);
  t.engine.resume(run.runId);
  await flush();
  assert.equal(t.sent.length, 2);
});

test('cancel stops unsent work, asks the sent one to stop and keeps a result that still arrives', async () => {
  const t = setup({ lanes: 1 });
  const run = t.start('a', ['1', '2']);
  await flush();
  t.engine.cancel(run.runId);
  assert.deepEqual(t.cancelled, ['1']);
  t.sent[0].done();
  await flush();
  assert.equal(t.sent.length, 1);
  assert.deepEqual(t.store.get(run.runId).jobs.map((job) => job.status), ['applied', 'cancelled']);
  assert.equal(t.store.get(run.runId).status, 'cancelled');
});

test('the same item is not sent twice by a second run', async () => {
  const t = setup();
  t.start('a', ['1']);
  assert.throws(() => t.start('a', ['1']), /already making/);
});

test('a refused spend or an approval pauses the run for the person', async () => {
  const t = setup({ permit: async () => ({ ok: false, reason: 'Spending limit reached.' }) });
  const run = t.start('a', ['1']);
  await flush();
  assert.equal(t.sent.length, 0);
  assert.equal(t.store.get(run.runId).status, 'needs-you');
  assert.equal(t.store.get(run.runId).waitingReason, 'Spending limit reached.');
});

test('a worker that dies leaves the outcome unknown, and it is not sent again by itself', async () => {
  const t = setup();
  const run = t.start('a', ['1']);
  await flush();
  t.sent[0].crash();
  await flush();
  assert.equal(t.store.get(run.runId).jobs[0].status, 'unknown');
  t.engine.retry(run.runId);
  await flush();
  assert.equal(t.sent.length, 1);
  t.engine.retry(run.runId, { includeUnknown: true });
  await flush();
  assert.equal(t.sent.length, 2);
});

test('a run whose only job lost its window is interrupted, not finished', async () => {
  const t = setup();
  const run = t.start('a', ['project'], { type: 'autonomous' });
  await flush();
  t.sent[0].crash();
  await flush();
  assert.equal(t.store.get(run.runId).status, 'interrupted');
  t.engine.resume(run.runId);
  await flush();
  assert.equal(t.sent.length, 2);
});

test('"Run next" puts a waiting run ahead of the ones before it', async () => {
  const t = setup({ lanes: 1 });
  t.start('a', ['1', '2']);
  t.start('b', ['1']);
  const last = t.start('c', ['1']);
  await flush();
  t.engine.prioritize(last.runId);
  t.sent[0].done();
  await flush();
  assert.equal(names(t.sent)[1], 'c:1');
});

test('after a restart nothing is sent until resumed, and what was made stays', async () => {
  const first = setup({ lanes: 1 });
  const run = first.start('a', ['1', '2']);
  await flush();
  first.sent[0].done();
  await flush();
  // The app is closed here, with the second request on its way.
  first.store.recover();
  const second = setup({ store: first.store });
  await second.engine.tick();
  await flush();
  assert.equal(second.sent.length, 0);
  second.engine.resume(run.runId);
  await flush();
  assert.equal(second.sent.length, 0, 'an unknown outcome is not sent again');
  assert.deepEqual(second.store.get(run.runId).jobs.map((job) => job.status), ['applied', 'unknown']);
});

test('a result the editor could not take stays made and is put in later, once', async () => {
  let open = false;
  const got = [];
  const store = createRunStore(fs.mkdtempSync(path.join(os.tmpdir(), 'engine-')));
  const engine = createRunEngine({
    store,
    worker: () => ({ execute: async () => ({ ok: true, outputs: ['clip'] }), cancel: () => {}, close: () => {} }),
    apply: async (run, job) => { if (!open) throw new Error('The editor window is closed.'); got.push(job.itemId); return {}; },
  });
  const run = engine.start({ projectId: 'a', projectPath: '/a', type: 'filming', items: [{ itemId: '1' }] });
  await flush();
  assert.equal(store.get(run.runId).jobs[0].status, 'produced');
  assert.throws(() => engine.remove(run.runId), /not in its project yet/);
  open = true;
  await engine.applyPending();
  await engine.applyPending();
  assert.deepEqual(got, ['1']);
  assert.equal(store.get(run.runId).jobs[0].status, 'applied');
});

test('a saved project whose shots have no ids gets them, and existing ones are kept', () => {
  const { withShotIds } = require('./run-model');
  let n = 0;
  const made = withShotIds({ projectHub: { shotPrompts: [{ shot: 1 }, { shot: 2, shotId: 'keep' }] } }, () => String((n += 1)));
  assert.deepEqual(made.projectHub.shotPrompts.map((shot) => shot.shotId), ['shot_1', 'keep']);
  assert.equal(withShotIds(made, () => 'x'), null);
});
