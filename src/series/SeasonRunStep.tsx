/** Season run (plan 108, stage 11): make several episodes one after another. It will not start without a spending limit. */
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getForm, patchForm, subscribeForm, type PauseChoice } from './runForm';
import { notify } from '../services/appDialogs';
import type { ShotPrompt } from '../types';
import { makeShotList } from './episodeShots';
import { RUN_STEPS, type RunStatus, type RunStepFn, type RunStepName } from './seasonRun';
import { getRunView, IDLE_RUN, resumeRun, sayRun, startRun, stopRun, subscribeRun } from './seasonRunStore';
import { projectPathOf } from './progressRead';
import { sendProblem } from './sendEpisode';
import { readScript, scriptPrompt, SCRIPT_SCHEMA } from './seriesAi';
import { changeEpisode, findEpisode } from './series';
import type { StepProps } from './SeriesBuilder';
import { Panel, useTextModel } from './seriesUi';
import { getSeriesStore } from './useSeries';
import { costReading, runStepCost, type EpisodeCostReading } from './usageReading';
import { statProjectSummary } from '../services/projectService';
import { writeProjectSetupPrefs } from '../workspaces/project-hub/hubPrefs';

/** How a planned amount per episode is split over the steps. These are planning numbers, used to ask before spending and as a fallback; what a finished run cost is read from the project's usage ledger. */
const WEIGHTS: Record<RunStepName, number> = { send: 0, setup: 0, script: 0.01, shots: 0.01, concept: 0.1, storyboard: 0.2, filming: 0.59, review: 0.09 };
const DEFAULT_PER_EPISODE = 25;
export const estimateStep = (perEpisode: number, step: RunStepName): number => Math.round(perEpisode * WEIGHTS[step] * 100) / 100;
const STEP_NAME: Record<RunStepName, string> = { send: 'Make the project', setup: 'Setup', script: 'Script', shots: 'Shots', concept: 'Concept', storyboard: 'Storyboard', filming: 'Filming', review: 'Review' };
const STATUS_TEXT: Record<RunStatus, string> = { ready: 'Ready', running: 'Running', waiting: 'Waiting for your OK', stopped: 'Stopped', cap: 'Stopped at the limit', finished: 'Finished' };
const AUTONOMOUS_FIRST: RunStepName = 'concept';

export const SeasonRunStep: React.FC<StepProps> = ({ series, change, actions, project }) => {
  const all = useMemo(() => series.seasons.flatMap((entry) => entry.episodes.map((episode, at) => ({ id: episode.id, title: episode.title, season: entry.title, number: at + 1, hasScript: Boolean(episode.script.trim()), sent: episode.sends.length > 0, state: episode.finished ? 'finished' : episode.sends.length ? 'project made' : episode.script.trim() ? 'script' : 'planned' }))), [series]);
  // What is typed here is kept outside the page, so leaving it while a run goes on does not clear it.
  const form = useSyncExternalStore(subscribeForm, () => getForm(series.id));
  const picked = useMemo(() => new Set(form.picked), [form.picked]);
  const setPicked = (update: Set<string> | ((now: Set<string>) => Set<string>)) => patchForm(series.id, { picked: [...(typeof update === 'function' ? update(new Set(form.picked)) : update)] });
  const writeMissing = form.writeMissing;
  const setWriteMissing = (value: boolean) => patchForm(series.id, { writeMissing: value });
  const pause: PauseChoice = form.pause ?? (series.setup?.pauseRule === 'step' ? 'each-step' : series.setup?.pauseRule === 'never' ? 'never' : 'before-spending');
  const setPause = (value: PauseChoice) => patchForm(series.id, { pause: value });
  const cap = form.cap;
  const setCap = (value: string) => patchForm(series.id, { cap: value });
  // The run lives outside the page: it goes on while Project work is shown, and this page shows it again.
  const stored = useSyncExternalStore(subscribeRun, getRunView);
  const { status, log, waiting, report, spent, cap: runCap } = stored.seriesId === series.id ? stored : IDLE_RUN;
  const text = useTextModel();
  const perEpisode = series.setup?.limitSpending && series.setup.amountPerEpisode ? series.setup.amountPerEpisode : DEFAULT_PER_EPISODE;
  const chosen = all.filter((entry) => picked.has(entry.id));
  const perEpisodeTotal = RUN_STEPS.reduce((sum, step) => sum + estimateStep(perEpisode, step), 0);
  const estimate = chosen.length * perEpisodeTotal + (writeMissing ? chosen.filter((entry) => !entry.hasScript).length * 0.06 : 0);
  const capNumber = Number(cap);
  const desktop = Boolean(project?.createNew && project.runAutonomous);

  // The autonomous run needs a shot list. An episode project starts with a script only, so the shots are made here with the app's own question.
  const breakIntoShots = async (current: typeof series, episodeId: string, episode: { sends: Array<{ projectPath: string }> }): Promise<{ cost: number; ok: boolean; message?: string }> => {
    const path = projectPathOf(episode as Parameters<typeof projectPathOf>[0]);
    if (!path || !project?.apply) return { cost: 0, ok: false, message: 'The shots need the desktop app and a made project.' };
    const read = async () => { try { return await statProjectSummary(path); } catch { return null; } };
    const before = await read();
    if (before && before.shotsTotal > 0) return { cost: 0, ok: true, message: 'The project already has shots.' };
    let shots: ShotPrompt[] = [];
    await text.run('Break the script into shots', async () => {
      const { generateShotImagePrompts } = await import('../services/geminiService');
      shots = await makeShotList(current, episodeId, (script, guidelines, style, aspect) => generateShotImagePrompts(script, guidelines, style, aspect as Parameters<typeof generateShotImagePrompts>[3]));
    });
    if (!shots.length) return { cost: 0, ok: false, message: 'The shots were not made. Nothing was changed.' };
    // An open project is filled on screen; any other one in its saved copy, so the person's work is not switched away.
    const open = project.state?.();
    if (open && open.storyBible.seriesEpisode?.episodeId === episodeId) project.apply({ storyBible: open.storyBible, references: open.references, shotPrompts: shots });
    else if (project.writeShots) {
      try { await project.writeShots(path, shots); } catch (problem) { return { cost: 0.06, ok: false, message: `The shots could not be written into the project: ${problem instanceof Error ? problem.message : String(problem)}` }; }
    } else return { cost: 0.06, ok: false, message: 'The shots need the desktop app.' };
    // The autonomous run opens the project from its folder, so wait until the shots are saved there.
    for (let wait = 0; wait < 25; wait += 1) {
      const now = await read();
      if (now && now.shotsTotal >= shots.length) return { cost: 0.06, ok: true, message: `${shots.length} shots made.` };
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    return { cost: 0.06, ok: false, message: 'The shots were made but the project did not save them in time. Press Resume to try again.' };
  };

  // Making a project opens it in the editor: the project the person had open is opened again straight after.
  const sendKeepingPlace = async (episodeId: string) => {
    const before = project?.state?.()?.path;
    await actions.send(episodeId, { stay: true });
    await new Promise((resolve) => setTimeout(resolve, 500));
    const after = project?.state?.()?.path;
    if (before && after !== before) await project?.returnTo?.(before);
  };

  const stepFn: RunStepFn = async (episodeId, step) => {
    const fresh = (await getSeriesStore().get(series.id)) ?? series;
    const found = findEpisode(fresh, episodeId);
    if (!found) return { cost: 0, ok: false, message: 'The episode is not in the series any more.' };
    if (step === 'send') {
      if (found.episode.sends.length) return { cost: 0, ok: true, message: 'The project exists.' };
      const blocked = sendProblem(fresh, episodeId);
      if (blocked) return { cost: 0, ok: false, message: blocked };
      await sendKeepingPlace(episodeId);
      const after = (await getSeriesStore().get(series.id)) ?? fresh;
      return findEpisode(after, episodeId)?.episode.sends.length ? { cost: 0, ok: true } : { cost: 0, ok: false, message: 'The project was not made (no folder was chosen, or this window cannot make projects).' };
    }
    if (step === 'script') {
      if (found.episode.script.trim()) return { cost: 0, ok: true, message: 'The script is there.' };
      let written = '';
      await text.run('Write the script', async (ask) => { written = readScript(await ask(scriptPrompt(fresh, episodeId), SCRIPT_SCHEMA)); });
      if (!written.trim()) return { cost: 0, ok: false, message: 'The text model did not give a script.' };
      await change((entry) => ({ ...entry, seasons: entry.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => (episode.id === episodeId ? { ...episode, script: written } : episode)) })) }));
      return { cost: 0.06, ok: true };
    }
    if (step === 'setup') return { cost: 0, ok: true, message: 'Setup came with the project.' };
    if (step === 'shots') return breakIntoShots(fresh, episodeId, found.episode);
    // The picture and clip steps are the app's own autonomous run, started once for the project at its first step.
    if (step === AUTONOMOUS_FIRST) {
      const path = projectPathOf(found.episode);
      if (!path || !project?.runAutonomous) return { cost: 0, ok: false, message: 'The autonomous run needs the desktop app and a made project.' };
      // The real cost is the change in the project's priced usage ledger over the run (read from its folder). The planning number is the fallback.
      const readCost = async (): Promise<EpisodeCostReading | null> => { try { return costReading(await statProjectSummary(path), new Date().toISOString()); } catch { return null; } };
      const before = await readCost();
      // The choice made on this page is the one that counts for the run: the project would otherwise keep the pause rule copied from the series Setup (APP-1138).
      writeProjectSetupPrefs(path.trim().toLowerCase(), { pauseMode: pause === 'each-step' ? 'step' : pause === 'before-spending' ? 'spend' : 'never' });
      // The run's own limit holds inside the episode too: what is left is checked before every paid call (audit F-0006).
      const held = getRunView();
      const result = await project.runAutonomous([path], Math.max(0, (held.cap || capNumber) - held.spent));
      const after = await readCost();
      const planning = (['concept', 'storyboard', 'filming', 'review'] as RunStepName[]).reduce((sum, name) => sum + estimateStep(perEpisode, name), 0);
      const counted = runStepCost(before, after, planning);
      if (after) await change((entry) => changeEpisode(entry, episodeId, { cost: after }));
      sayRun(result && result.ok === false && counted.source !== 'read' ? 'The run stopped before it made anything, so no cost was counted.' : counted.note);
      // A run that stopped before making anything is not charged the planning number: only a cost that was read counts.
      if (result && result.ok === false) return { cost: counted.source === 'read' ? counted.cost : 0, ok: false, message: `The autonomous run stopped: ${result.message || 'it needs you.'} Fix it, then press Resume here.${counted.source === 'read' ? ` ${counted.note}` : ''}` };
      return { cost: counted.cost, ok: true, message: `Made by the autonomous run. ${counted.note}` };
    }
    return { cost: 0, ok: true, message: 'Made by the autonomous run.' };
  };

  const start = () => {
    try {
      startRun(series.id, { episodes: chosen.map((entry) => ({ id: entry.id, title: entry.title, hasScript: entry.hasScript, sent: entry.sent })), cap: capNumber, pauseRule: pause, writeMissingScripts: writeMissing, estimate: (_id, step) => estimateStep(perEpisode, step) }, stepFn);
    } catch (problem) { notify(problem instanceof Error ? problem.message : String(problem), { tone: 'error' }); }
  };
  const resume = () => resumeRun(stepFn, capNumber > 0 ? capNumber : undefined);
  const working = status === 'running';
  // While the project's own autonomous run waits for the person, this page shows why and has the Resume (APP-1149).
  const projectRef = useRef(project);
  projectRef.current = project;
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => {
    if (status !== 'running') { setHeld(null); return undefined; }
    const tick = () => setHeld(projectRef.current?.autonomous?.held() ?? null);
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [status]);
  const stop = () => { stopRun(); if (held) projectRef.current?.autonomous?.stop(); };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Panel title="Episodes">
        {all.length === 0 && <p className="text-xs text-fg-muted">This series has no episodes yet.</p>}
        <div className="max-h-[420px] space-y-1 overflow-auto">
          {all.map((entry) => (
            <label key={entry.id} className="flex items-center justify-between gap-2 rounded-md border border-line px-2 py-1 text-sm">
              <span className="flex min-w-0 items-center gap-2"><input type="checkbox" checked={picked.has(entry.id)} disabled={working} onChange={(event) => setPicked((now) => { const next = new Set(now); if (event.target.checked) next.add(entry.id); else next.delete(entry.id); return next; })} /><span className="truncate">{entry.season} · episode {entry.number}{entry.title ? `: ${entry.title}` : ''}</span></span>
              <span className="rounded-full border border-line px-2 text-[11px] text-fg-muted">{entry.state}</span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2"><button type="button" className="app-button app-quiet" disabled={working} onClick={() => setPicked(new Set(all.filter((entry) => !entry.sent).map((entry) => entry.id)))}>Pick those without a project</button><button type="button" className="app-button app-quiet" disabled={working} onClick={() => setPicked(new Set())}>Clear</button></div>
        <p className="text-xs text-fg-muted">Each episode goes through: make the project, script, then the app's autonomous run for pictures, frames, clips and the review. The timeline shows the progress of every project.</p>
      </Panel>
      <Panel title="Before it starts">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={writeMissing} disabled={working} onChange={(event) => setWriteMissing(event.target.checked)} />Write missing scripts (about 6 cents each)</label>
        <label className="block text-xs text-fg-muted">Pause for my OK<select className="app-select mt-1 w-full text-sm text-fg" value={pause} disabled={working} onChange={(event) => setPause(event.target.value as typeof pause)}><option value="before-spending">Before spending</option><option value="each-step">Before each step</option><option value="never">Never</option></select></label>
        <label className="block text-xs text-fg-muted">Spending limit for this run (required)<input className="app-input mt-1 w-full text-sm text-fg" type="number" min={0} value={cap} disabled={working} placeholder="For example 40" onChange={(event) => setCap(event.target.value)} /></label>
        <p className="rounded-md bg-surface p-2 text-xs text-fg-muted">{chosen.length} {chosen.length === 1 ? 'episode' : 'episodes'}, about {estimate.toFixed(2)} in all as a planning number (your amount per episode, {perEpisode}, split over the steps). Each page shows the real price before it spends, and after an episode's run the cost counted is read from that project's usage ledger (the planning number is only used when it cannot be read). {capNumber > 0 && capNumber < estimate ? <span className="text-warn">The run will stop at the limit before the last episode.</span> : null}</p>
        {!desktop && <p className="text-xs text-warn">Making projects and the autonomous run need the desktop app.</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="app-button app-primary" disabled={working || !(capNumber > 0) || chosen.length === 0 || !desktop} onClick={start}>Start the run</button>
          <button type="button" className="app-button app-secondary" disabled={!working} onClick={stop}>Stop</button>
          <button type="button" className="app-button app-secondary" disabled={working || !(status === 'waiting' || status === 'stopped' || status === 'cap')} onClick={resume}>Resume</button>
        </div>
        <p className="text-xs text-fg-muted">It never starts until a limit is set. At the limit it stops and the episode is parked as "Needs you".</p>
        <div aria-live="polite" className="space-y-1 text-sm">
          <p><span className="font-medium text-fg">{STATUS_TEXT[status]}.</span> <span className="text-fg-muted">{log}</span></p>
          {waiting && <p className="text-warn">{waiting.text}</p>}
          {held && (
            <div className="space-y-1 rounded-md border border-line bg-surface p-2">
              <p className="text-warn">The project's own run is waiting for you: {held}</p>
              <button type="button" className="app-button app-secondary" onClick={() => projectRef.current?.autonomous?.resume()}>Resume the project's run</button>
            </div>
          )}
          <p className="text-xs text-fg-muted">Counted so far: {spent.toFixed(2)} of {runCap > 0 ? runCap : capNumber > 0 ? capNumber : '(no limit set)'}</p>
          <div className="h-2 overflow-hidden rounded-full border border-line bg-surface" role="progressbar" aria-valuenow={(runCap || capNumber) > 0 ? Math.min(100, Math.round((spent / (runCap || capNumber)) * 100)) : 0} aria-valuemin={0} aria-valuemax={100} aria-label="Share of the limit used"><div className="h-full bg-accent" style={{ width: `${(runCap || capNumber) > 0 ? Math.min(100, (spent / (runCap || capNumber)) * 100) : 0}%` }} /></div>
        </div>
        {report && (
          <div className="space-y-1 text-xs">
            <p className="font-medium text-fg">Report</p>
            <p>Done: {report.done.length} · Paused: {report.paused.length} · Failed: {report.failed.length} · Not started: {report.notStarted.length}</p>
            {report.parked.map((entry) => <p key={`${entry.episodeId}-${entry.step}`} className="text-warn">Needs you: {STEP_NAME[entry.step]}. {entry.reason}</p>)}
            {report.failed.map((entry) => <p key={`${entry.episodeId}-${entry.step}-f`} className="text-danger">{STEP_NAME[entry.step]} failed: {entry.message}</p>)}
          </div>
        )}
      </Panel>
    </div>
  );
};
