// Plan 109: run and job states, the run store and the project id.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const model = require('./run-model');
const { createRunStore } = require('./run-store');
const { withProjectId } = require('./project-id');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'runs-'));
const make = () => model.createRun({ projectId: 'prj-a', projectPath: '/a', type: 'filming', items: [{ itemId: '1', shotId: 's1' }, { itemId: '2', shotId: 's2', dependsOn: '1' }, { itemId: '3', dependsOn: '2' }] });
const setJob = (run, itemId, ...states) => ({ ...run, jobs: run.jobs.map((job) => (job.itemId === itemId ? states.reduce((j, s) => model.moveJob(j, s), job) : job)) });
const statuses = (run) => run.jobs.map((job) => job.status);

test('every job carries its project, run, job and shot', () => {
  const run = make();
  assert.deepEqual([run.jobs[0].projectId, run.jobs[0].runId, run.jobs[0].shotId], ['prj-a', run.runId, 's1']);
  assert.match(run.jobs[0].jobId, /^job-/);
  assert.throws(() => model.createRun({ projectPath: '/a', type: 'filming', items: [{ itemId: '1' }] }), /project id/);
  assert.throws(() => model.createRun({ projectId: 'p', projectPath: '/a', type: 'filming', items: [{ itemId: '1' }, { itemId: '1' }] }), /twice/);
});

test('states only move forward in allowed ways', () => {
  const run = make();
  assert.throws(() => model.moveRun(run, 'finished'), /cannot go from queued/);
  assert.throws(() => model.moveJob(run.jobs[0], 'applied'), /cannot go from waiting/);
});

test('a dependent job waits, then is ready, and is blocked when upstream fails', () => {
  let run = model.settleDependencies(make());
  assert.deepEqual(statuses(run), ['waiting', 'waiting', 'waiting']);
  const done = model.settleDependencies(setJob(run, '1', 'ready', 'submitting', 'produced'));
  assert.equal(done.jobs[1].status, 'ready');
  const failed = model.settleDependencies(model.settleDependencies(setJob(run, '1', 'ready', 'submitting', 'failed')));
  assert.deepEqual(statuses(failed), ['failed', 'blocked', 'blocked']);
});

test('retry keeps successes and does not resend an unknown outcome by itself', () => {
  let run = model.moveRun(make(), 'running');
  run = setJob(run, '1', 'ready', 'submitting', 'produced');
  run = setJob(run, '2', 'ready', 'submitting', 'unknown');
  const again = model.retryRun(model.moveRun(run, 'finished'));
  assert.deepEqual(statuses(again).slice(0, 2), ['produced', 'unknown']);
  assert.equal(model.retryRun(model.moveRun(run, 'finished'), { includeUnknown: true }).jobs[1].status, 'ready');
});

test('after a restart a sent request without an id is unknown, one with an id stays fetchable', () => {
  let run = model.moveRun(make(), 'running');
  run = setJob(run, '1', 'ready', 'submitting');
  run = setJob(run, '3', 'ready', 'submitting', 'submitted');
  run.jobs[2].requests = [{ provider: 'x', id: 'abc' }];
  const store = createRunStore(temp());
  store.save(run);
  const [after] = store.recover();
  assert.equal(after.status, 'interrupted');
  assert.deepEqual(statuses(after), ['unknown', 'waiting', 'submitted']);
});

test('keys never reach a run file', () => {
  const root = temp();
  const store = createRunStore(root);
  const run = store.save(make());
  store.saveFile(run.runId, 'snapshot', { settings: { apiKey: 'sk-1', klingAccessToken: 'x', tokens: 3 } });
  assert.deepEqual(store.readFile(run.runId, 'snapshot'), { settings: { tokens: 3 } });
  assert.throws(() => store.get('../x'), /Not a run id/);
});

test('a folder keeps its project id; a Save As into a new folder gets its own', () => {
  const file = path.join(temp(), 'project.json');
  const first = withProjectId(file, { name: 'A' });
  fs.writeFileSync(file, JSON.stringify(first));
  assert.equal(withProjectId(file, { name: 'A' }).projectId, first.projectId);
  const other = withProjectId(path.join(temp(), 'project.json'), first);
  assert.notEqual(other.projectId, first.projectId);
});
