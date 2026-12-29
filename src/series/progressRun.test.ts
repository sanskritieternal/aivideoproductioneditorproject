import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cachedProgress, nextStep, progressDots, progressRecord, progressShare, stepStatesFromProject } from './progress.ts';
import { createRun, type RunStepFn, type RunStepName } from './seasonRun.ts';
import { PROGRESS_STEPS } from './typesExtra.ts';

const summary = (over = {}) => ({ shotsTotal: 10, shotsFramed: 10, shotsFilmed: 4, referencesTotal: 5, referencesWithImage: 5, ...over });

test('an unreadable folder is unknown on every step, never none', () => {
  for (const value of [null, undefined]) {
    const steps = stepStatesFromProject(value);
    assert.deepEqual(Object.keys(steps), [...PROGRESS_STEPS]);
    assert.ok(Object.values(steps).every((state) => state === 'unknown'));
  }
});

test('steps from a summary', () => {
  const steps = stepStatesFromProject(summary());
  assert.equal(steps.setup, 'done');
  assert.equal(steps.script, 'done');
  assert.equal(steps.concept, 'done');
  assert.equal(steps.storyboard, 'done');
  assert.equal(steps.filming, 'part');
  assert.equal(steps.world, 'unknown');
  assert.equal(steps.review, 'unknown');
  assert.equal(steps.marketing, 'unknown');
  assert.equal(steps.publishing, 'unknown');
  const fresh = stepStatesFromProject(summary({ shotsTotal: 0, shotsFramed: 0, shotsFilmed: 0, referencesTotal: 0, referencesWithImage: 0, hasScript: false, hasSetup: true, hasWorld: true, hasMarketing: false, review: 'part', publishing: 'draft' }));
  assert.deepEqual(fresh, { setup: 'done', script: 'none', world: 'done', concept: 'none', storyboard: 'none', filming: 'none', review: 'part', marketing: 'none', publishing: 'part' });
  assert.equal(stepStatesFromProject(summary({ publishing: 'published' })).publishing, 'done');
  assert.equal(stepStatesFromProject(summary({ shotsFramed: 3, shotsFilmed: 0, referencesWithImage: 2 })).storyboard, 'part');
  assert.equal(stepStatesFromProject(summary({ shotsFilmed: 0 })).filming, 'none');
  assert.equal(stepStatesFromProject({ shotsTotal: Number.NaN, shotsFramed: 0, shotsFilmed: 0, referencesTotal: 0, referencesWithImage: 0 }).storyboard, 'none');
});

test('dots, share and next step', () => {
  const steps = stepStatesFromProject(summary());
  assert.equal(progressDots(steps).length, 9);
  assert.equal(progressDots(steps)[0].label, 'Setup');
  assert.equal(progressShare(steps), 0.9); // 4 done + 1 half over 5 known
  assert.equal(progressShare(stepStatesFromProject(null)), null);
  assert.equal(nextStep(steps), 'filming');
  assert.equal(nextStep(stepStatesFromProject(null)), null);
});

test('cached progress knows its age and when it is stale', () => {
  const record = progressRecord(summary(), '2026-01-01T00:00:00.000Z');
  const now = new Date('2026-01-01T00:10:00.000Z').getTime();
  const fresh = cachedProgress({ progress: record }, now, 15 * 60_000);
  assert.equal(fresh?.fresh, true);
  assert.equal(fresh?.ageMs, 600_000);
  assert.equal(cachedProgress({ progress: record }, now, 5 * 60_000)?.fresh, false);
  assert.equal(cachedProgress({}, now, 1000), null);
  assert.equal(cachedProgress({ progress: { at: 'garbage', steps: record.steps } }, now, 1000)?.fresh, false);
  assert.equal(cachedProgress({ progress: record }, '2026-01-01T00:00:00.000Z', 0)?.fresh, true);
  const old = { at: record.at, steps: { setup: 'done' } as never };
  assert.equal(cachedProgress({ progress: old }, now, 1e9)?.steps.review, 'unknown');
});

// ---- season run --------------------------------------------------------------------------------------------------------------

const eps = (n: number, over = {}) => Array.from({ length: n }, (_, at) => ({ id: `e${at + 1}`, hasScript: true, ...over }));
const log: Array<[string, RunStepName]> = [];
const fake = (cost: (step: RunStepName) => number = () => 1, fail?: (id: string, step: RunStepName) => boolean): RunStepFn => (id, step) => {
  log.push([id, step]);
  return fail?.(id, step) ? { ok: false, cost: 0, message: 'broke' } : { ok: true, cost: cost(step) };
};
const price = (step: RunStepName) => (step === 'filming' ? 5 : step === 'send' || step === 'setup' ? 0 : 1);

test('a run refuses to start without a limit above zero', () => {
  for (const cap of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) assert.throws(() => createRun({ episodes: eps(1), cap, pauseRule: 'never', writeMissingScripts: false }), /spending limit/);
  assert.throws(() => createRun({ episodes: [], cap: 5, pauseRule: 'never', writeMissingScripts: false }), /no episodes/);
});

test('a run goes through every step of every episode and reports', async () => {
  log.length = 0;
  const run = createRun({ episodes: eps(2), cap: 100, pauseRule: 'never', writeMissingScripts: false });
  assert.equal(run.status(), 'ready');
  assert.equal(await run.go(fake(price)), 'finished');
  assert.deepEqual(log.filter(([id]) => id === 'e1').map(([, step]) => step), ['send', 'setup', 'shots', 'concept', 'storyboard', 'filming', 'review']); // script is there, so skipped
  const report = run.report();
  assert.deepEqual(report.done, ['e1', 'e2']);
  assert.equal(report.cost, 18);
  assert.deepEqual([report.paused, report.failed, report.parked, report.notStarted], [[], [], [], []]);
  assert.equal(await run.go(fake(price)), 'finished'); // nothing runs twice
  assert.equal(log.length, 14);
});

test('an episode that was sent already skips the send step; a missing script is written when allowed', async () => {
  log.length = 0;
  const run = createRun({ episodes: [{ id: 'a', sent: true, hasScript: true }, { id: 'b' }], cap: 100, pauseRule: 'never', writeMissingScripts: true });
  await run.go(fake());
  assert.deepEqual(log.filter(([id]) => id === 'a').map(([, step]) => step)[0], 'setup');
  assert.ok(log.some(([id, step]) => id === 'b' && step === 'script'));
});

test('a missing script parks the episode when not allowed to write it, and the run goes on', async () => {
  log.length = 0;
  const run = createRun({ episodes: [{ id: 'a' }, { id: 'b', hasScript: true }], cap: 100, pauseRule: 'never', writeMissingScripts: false });
  assert.equal(await run.go(fake()), 'finished');
  const report = run.report();
  assert.deepEqual(report.parked.map((entry) => [entry.episodeId, entry.step]), [['a', 'script']]);
  assert.match(report.parked[0].reason, /no script/);
  assert.equal(run.episodeState('a'), 'needs-you');
  assert.deepEqual(report.done, ['b']);
});

test('the run stops before a step whose estimate would pass the limit and parks that episode', async () => {
  log.length = 0;
  const run = createRun({ episodes: eps(3), cap: 12, pauseRule: 'never', writeMissingScripts: false, estimate: (_id, step) => price(step) });
  assert.equal(await run.go(fake(price)), 'cap');
  const report = run.report();
  // episode 1 costs 9; episode 2 has 3 spent after shots, concept, storyboard, then filming (5) would pass 12
  assert.deepEqual(report.done, ['e1']);
  assert.equal(report.cost, 12);
  assert.deepEqual(report.parked.map((entry) => [entry.episodeId, entry.step]), [['e2', 'filming']]);
  assert.match(report.parked[0].reason, /spending limit of 12/);
  assert.deepEqual(report.notStarted, ['e3']);
  assert.ok(report.cost <= 12);
  assert.equal(await run.go(fake(price)), 'cap');
  assert.equal(log.length, 7 + 5); // nothing more ran
});

test('real cost over the limit also stops the run and parks the open episode', async () => {
  const run = createRun({ episodes: eps(2), cap: 3, pauseRule: 'never', writeMissingScripts: false });
  assert.equal(await run.go(fake(() => 2)), 'cap');
  const report = run.report();
  assert.equal(report.cost, 4);
  assert.deepEqual(report.parked.map((entry) => entry.episodeId), ['e1']);
  assert.match(report.parked[0].reason, /limit of 3 is reached/);
});

test('each-step waits before every step except the first and goes on after resume', async () => {
  log.length = 0;
  const run = createRun({ episodes: eps(1), cap: 100, pauseRule: 'each-step', writeMissingScripts: false });
  assert.equal(await run.go(fake()), 'waiting');
  assert.equal(log.length, 1);
  assert.deepEqual([run.waiting()?.step, run.waiting()?.reason], ['setup', 'each-step']);
  assert.equal(await run.go(fake()), 'waiting'); // not approved: nothing runs
  assert.equal(log.length, 1);
  run.resume();
  assert.equal(await run.go(fake()), 'waiting');
  assert.equal(log.length, 2);
  assert.equal(run.waiting()?.step, 'shots');
  assert.equal(run.report().paused.join(), 'e1');
  for (let guard = 0; guard < 10 && run.status() !== 'finished'; guard += 1) { run.resume(); await run.go(fake()); }
  assert.equal(run.status(), 'finished');
  assert.equal(log.length, 7);
});

test('before-spending waits only before steps that cost money', async () => {
  log.length = 0;
  const run = createRun({ episodes: eps(1), cap: 100, pauseRule: 'before-spending', writeMissingScripts: false });
  assert.equal(await run.go(fake()), 'waiting');
  assert.deepEqual(log.map(([, step]) => step), ['send', 'setup']); // free steps ran
  assert.equal(run.waiting()?.step, 'shots');
  assert.match(run.waiting()!.text, /can cost money/);
  // with estimates the steps that estimate zero run on
  log.length = 0;
  const priced = createRun({ episodes: eps(1), cap: 100, pauseRule: 'before-spending', writeMissingScripts: false, estimate: (_id, step) => (step === 'filming' ? 3 : 0) });
  assert.equal(await priced.go(fake()), 'waiting');
  assert.deepEqual(log.map(([, step]) => step), ['send', 'setup', 'shots', 'concept', 'storyboard']);
  assert.equal(priced.waiting()?.estimate, 3);
  priced.resume();
  assert.equal(await priced.go(fake()), 'finished');
});

test('stop and resume', async () => {
  log.length = 0;
  let run!: ReturnType<typeof createRun>;
  run = createRun({ episodes: eps(2), cap: 100, pauseRule: 'never', writeMissingScripts: false });
  const stopAfterTwo: RunStepFn = (id, step) => { log.push([id, step]); if (log.length === 2) run.stop(); return { ok: true, cost: 1 }; };
  assert.equal(await run.go(stopAfterTwo), 'stopped');
  assert.equal(log.length, 2);
  assert.equal(await run.go(fake()), 'stopped'); // stays stopped until resume
  assert.equal(log.length, 2);
  assert.deepEqual(run.report().paused, ['e1']);
  run.resume();
  assert.equal(await run.go(fake()), 'finished');
  assert.equal(log.length, 14);
  assert.equal(run.report().cost, 2 + 12);
});

test('a failing or throwing step marks the episode failed and the run goes on with the next', async () => {
  log.length = 0;
  const run = createRun({ episodes: eps(3), cap: 100, pauseRule: 'never', writeMissingScripts: false });
  const step: RunStepFn = (id, name) => {
    log.push([id, name]);
    if (id === 'e1' && name === 'concept') return { ok: false, cost: 0, message: 'no picture' };
    if (id === 'e2' && name === 'filming') throw new Error('network down');
    return { ok: true, cost: 1 };
  };
  assert.equal(await run.go(step), 'finished');
  const report = run.report();
  assert.deepEqual(report.done, ['e3']);
  assert.deepEqual(report.failed, [{ episodeId: 'e1', step: 'concept', message: 'no picture' }, { episodeId: 'e2', step: 'filming', message: 'network down' }]);
  assert.equal(run.episodeState('e1'), 'failed');
  assert.ok(!log.some(([id, name]) => id === 'e1' && name === 'storyboard'));
});

test('stop while waiting, then resume, waits again for the same step', async () => {
  const run = createRun({ episodes: eps(1), cap: 10, pauseRule: 'each-step', writeMissingScripts: false });
  await run.go(fake());
  assert.equal(run.status(), 'waiting');
  run.stop();
  assert.equal(run.status(), 'stopped');
  run.resume();
  assert.equal(await run.go(fake()), 'waiting');
  assert.equal(run.waiting()?.step, 'setup');
});

test('a raised limit lets a run that stopped at the limit take the same step again', async () => {
  const run = createRun({ episodes: eps(1), cap: 1, pauseRule: 'never', writeMissingScripts: false });
  assert.equal(await run.go(fake(() => 2)), 'cap');
  assert.equal(run.report().done.length, 0);
  run.resume(1); // not higher: stays stopped
  assert.equal(run.status(), 'cap');
  run.resume(100);
  assert.equal(await run.go(fake(() => 0)), 'finished');
  assert.deepEqual(run.report().done, ['e1']);
  assert.equal(run.report().parked.length, 0);
});

test('an episode without a script gets its script written before its project is made (APP-1148)', async () => {
  log.length = 0;
  const run = createRun({ episodes: [{ id: 'a' }, { id: 'b', hasScript: true }], cap: 100, pauseRule: 'never', writeMissingScripts: true });
  assert.equal(await run.go(fake()), 'finished');
  const stepsOf = (id: string) => log.filter(([episode]) => episode === id).map(([, step]) => step);
  assert.deepEqual(stepsOf('a').slice(0, 3), ['script', 'send', 'setup']);
  assert.deepEqual(stepsOf('b').slice(0, 2), ['send', 'setup'], 'an episode that has a script keeps its order');
});

test('a missing script still parks the episode before anything is made when writing is not allowed (APP-1148)', async () => {
  log.length = 0;
  const run = createRun({ episodes: [{ id: 'a' }], cap: 100, pauseRule: 'never', writeMissingScripts: false });
  await run.go(fake());
  assert.deepEqual(log, [], 'no project was made for an episode that cannot get a script');
  assert.deepEqual(run.report().parked.map((entry) => [entry.episodeId, entry.step]), [['a', 'script']]);
});
