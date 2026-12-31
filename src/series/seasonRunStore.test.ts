import test from 'node:test';
import assert from 'node:assert/strict';
import { getRunView, resumeRun, startRun, stopRun, subscribeRun } from './seasonRunStore.ts';
import { createRun, type RunStepFn } from './seasonRun.ts';
import { SCRIPT_COST, writeEpisodeScript } from './seasonScript.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';

const two = [{ id: 'a', hasScript: true, sent: true }, { id: 'b', hasScript: true, sent: true }];
const settled = () => new Promise<void>((resolve) => { const check = () => { if (getRunView().status !== 'running') { off(); resolve(); } }; const off = subscribeRun(check); check(); });

test('Stop while a step waits and then gives up keeps the episode, and Resume takes the same step again', async () => {
  let run!: ReturnType<typeof createRun>;
  run = createRun({ episodes: two, cap: 100, pauseRule: 'never', writeMissingScripts: false });
  await run.go((_id, step) => { if (step === 'concept') { run.stop(); return { cost: 0, ok: false, message: 'stopped' }; } return { cost: 0, ok: true }; });
  assert.equal(run.status(), 'stopped');
  assert.deepEqual([run.report().failed, run.report().paused, run.report().notStarted], [[], ['a'], ['b']]);
  run.resume();
  const ran: string[] = [];
  await run.go((id, step) => { ran.push(`${id}:${step}`); return { cost: 0, ok: true }; });
  assert.equal(ran[0], 'a:concept');
  assert.deepEqual(run.report().done, ['a', 'b']);
});

test('Stop on the Season page finishes the running step, takes no other, and Resume goes on', async () => {
  const ran: string[] = [];
  let release!: () => void;
  const step: RunStepFn = async (id, name) => {
    ran.push(`${id}:${name}`);
    if (ran.length === 1) await new Promise<void>((resolve) => { release = resolve; });
    return { cost: 1, ok: true };
  };
  startRun('s1', { episodes: two, cap: 100, pauseRule: 'never', writeMissingScripts: false }, step);
  stopRun();
  assert.equal(getRunView().status, 'running');
  assert.match(getRunView().log, /Stopping after the step/);
  release();
  await settled();
  assert.deepEqual([getRunView().status, ran.length, getRunView().spent], ['stopped', 1, 1]);
  resumeRun(step);
  await settled();
  assert.equal(getRunView().status, 'finished');
  assert.equal(new Set(ran).size, ran.length);
});

test('the script step writes a missing script and saves it, keeps one that is there, and says when none came', async () => {
  const series = newSeries('Pond', { seasons: [newSeason(1, [newEpisode({ id: 'e1', title: 'One' })])] });
  let saved = series;
  const change = async (update: (entry: typeof series) => typeof series) => { saved = update(saved); };
  const answering = (answer: string) => async (_label: string, job: (ask: () => Promise<string>) => Promise<void>) => { try { await job(async () => answer); return true; } catch { return false; } /* the panel's runner shows the error itself */ };

  const made = await writeEpisodeScript(series, 'e1', '', answering(JSON.stringify({ script: 'INT. POND - DAY. The frog looks up.' })), change);
  assert.deepEqual([made.ok, made.cost, saved.seasons[0].episodes[0].script], [true, SCRIPT_COST, 'INT. POND - DAY. The frog looks up.']);
  assert.deepEqual(await writeEpisodeScript(series, 'e1', 'already', answering(''), change), { cost: 0, ok: true, message: 'The script is there.' });
  saved = series;
  const none = await writeEpisodeScript(series, 'e1', '', answering(JSON.stringify({ script: '' })), change);
  assert.deepEqual([none.ok, none.cost, saved === series], [false, 0, true]);
  // The text model is not reachable: the panel's runner reports that itself and gives nothing back.
  const failed = await writeEpisodeScript(series, 'e1', '', async () => false, change);
  assert.equal(failed.ok, false);
});
