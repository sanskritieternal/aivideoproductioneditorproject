// Connects the app to background runs (plan 109). In the editor window it answers for spending and applies results; in a run
// window it does the work of one run.
import { useEffect, useRef } from 'react';
import type { ShotPrompt, ReferenceItem, MediaItem, UsageLedger } from '../types';
import { createRunApplier, samePath, type OpenProject, type SavedChange } from '../services/runEditor.ts';
import { createQuestionTrap, createRunWorker, keepMedia, type RunWorkerHost } from '../services/runWorker';
import { runAutonomousInWindow } from '../services/runAutonomous.ts';
import type { AutonomousDeps } from '../services/autonomousProject.ts';
import { applyGenerated, mergeProject, type ProjectParts } from '../services/projectMerge.ts';
import { savedParts, writeSavedParts } from '../services/lateResultsWrite';
import { toFileUrl, writeProjectBinaryFile } from '../services/projectService';
import { exportAutonomousOutput } from './useAutonomousRun';
import { runBridge } from '../services/runBridge.ts';
import { checkSpend, getSessionSpend, onSpendRecorded, recordSpend, seedSessionSpend, seedProjectSpend, projectSpent, allowUnpriced, getAllowedUnpriced, setRunBudget, setSpendProject } from '../services/spendGuard';
import { getGenerationLanesFor, subscribeGenerationLanes } from '../services/generationLanes.ts';
import { onJobKept } from '../services/providerJobLedger.ts';
import { shotRunKey, stopShotRun } from '../services/shotRunControl';
import { writeLateResults } from '../services/lateResultsWrite';
import { notify } from '../services/appDialogs';

export type BackgroundRunsApp = {
  projectPath: string | null;
  shotPrompts: ShotPrompt[];
  references: ReferenceItem[];
  mediaItems: MediaItem[];
  usageLedger: UsageLedger;
  setShotPrompts: (change: (previous: ShotPrompt[]) => ShotPrompt[]) => void;
  setReferences: (change: (previous: ReferenceItem[]) => ReferenceItem[]) => void;
  setMediaItems: (change: (previous: MediaItem[]) => MediaItem[]) => void;
  setUsageLedger: (change: (previous: UsageLedger) => UsageLedger) => void;
  /** Saves the open project, so a run starts from what is on screen. */
  save: () => Promise<boolean>;
  openProject: (folder: string) => Promise<boolean>;
  showPage: RunWorkerHost['showPage'];
  tidyShots: (shots: ShotPrompt[]) => ShotPrompt[];
  /** Everything a whole-project run can change, as it is on screen. */
  parts: () => ProjectParts;
  replaceParts: (parts: ProjectParts, changed: string[]) => void;
  agent: () => { tools: AutonomousDeps['tools']; getState: AutonomousDeps['getState'] };
};

const addUsage = (previous: UsageLedger, entries: any[]): UsageLedger => {
  const known = new Set(previous.entries.map((entry) => entry.id));
  const fresh = entries.filter((entry) => !known.has(entry.id));
  return fresh.length ? { ...previous, entries: [...previous.entries, ...fresh] } : previous;
};

export const useBackgroundRuns = (app: BackgroundRunsApp) => {
  const latest = useRef(app);
  latest.current = app;

  useEffect(() => {
    const api = (window as any).electron?.runs;
    if (!api) return;
    const records = () => ({ shotPrompts: latest.current.shotPrompts, references: latest.current.references, mediaItems: latest.current.mediaItems, usageLedger: latest.current.usageLedger.entries });
    const update = (list: string, change: (records: any[]) => any[]) => {
      const current = latest.current;
      const set = list === 'shotPrompts' ? current.setShotPrompts : list === 'references' ? current.setReferences : current.setMediaItems;
      (set as (change: (records: any[]) => any[]) => void)(change);
    };

    if (runBridge.isWorker) {
      const trap = createQuestionTrap();
      const inFlight = new Set<string>();
      const flags = { paused: false, cancelled: false };
      const autonomous = async (info: any, jobId: string) => {
        if (info.session) { seedSessionSpend(info.session); (info.session.allowed || []).forEach(allowUnpriced); }
        // This window has no open project of its own: the run's project is the one whose own limit counts here.
        setSpendProject(info.projectPath);
        seedProjectSpend(info.projectPath, info.session?.projectSpent);
        // A season run's limit holds inside the run too; what is left is kept on the run, so a Resume starts from there.
        if (typeof info.options.runBudget === 'number') setRunBudget(info.options.runBudget);
        const unspent = onSpendRecorded((spent) => api.spent(spent));
        // One file for one picture, however often it is handed over.
        const saved = new Map<string, string>();
        let file = 0;
        const save = async (url: string) => {
          const blob = await (await fetch(url)).blob();
          file += 1;
          const path = `media/runs/${jobId}/${Date.now()}-${file}.${blob.type.split('/')[1]?.split(/[;+]/)[0] || 'bin'}`;
          const written = await writeProjectBinaryFile(info.projectPath, path, new Uint8Array(await blob.arrayBuffer()));
          return toFileUrl(info.projectPath, typeof written === 'string' ? written : path);
        };
        /** Addresses the project already held are left as they are. */
        const remember = (value: unknown) => {
          if (typeof value === 'string') saved.set(value, value);
          else if (value && typeof value === 'object') Object.values(value).forEach(remember);
        };
        try {
          return await runAutonomousInWindow({
            ...latest.current.agent(),
            parts: () => latest.current.parts(),
            replace: (parts) => latest.current.replaceParts(parts, Object.keys(parts)),
            keep: async (parts, initial) => { if (initial) { remember(parts); return parts; } return keepMedia(parts, save, '', saved); },
            exportOutput: exportAutonomousOutput,
            publish: (payload) => api.publish(payload),
            progress: (payload) => api.progress(payload),
          }, info.projectPath, info.options, info.state, { paused: () => flags.paused, cancelled: () => flags.cancelled });
        } finally {
          unspent();
        }
      };
      const ready = api.workerInfo().then((info: any) => ({ info, worker: info.type === 'autonomous'
        ? { execute: ({ jobId }: { jobId: string }) => autonomous(info, jobId) }
        : createRunWorker({ openProject: (folder) => latest.current.openProject(folder), projectPath: () => latest.current.projectPath, showPage: (page) => latest.current.showPage(page), records, update }, info, trap) }));
      const unpause = api.onPauseRequest(() => { flags.paused = true; });
      const unkept = onJobKept((job) => { if (inFlight.size) api.reportRequest({ provider: job.provider, id: job.requestId }); });
      const unexecute = api.onExecute(async ({ callId, jobId, itemId }: { callId: number; jobId: string; itemId: string }) => {
        inFlight.add(jobId);
        try { api.answer({ callId, value: await (await ready).worker.execute({ jobId, itemId }) }); }
        catch (error) { api.answer({ callId, error: error instanceof Error ? error.message : String(error) }); }
        finally { inFlight.delete(jobId); }
      });
      const unabort = api.onAbort(async ({ itemId }: { itemId: string }) => {
        flags.cancelled = true;
        const { info } = await ready;
        if (info.type === 'autonomous') return;
        stopShotRun(shotRunKey(info.type === 'filming' ? 'video' : 'image', itemId));
      });
      api.workerReady();
      return () => { unexecute(); unabort(); unkept(); unpause(); };
    }

    runBridge.save = () => latest.current.save();
    runBridge.shotIdOf = (page, itemId) => (page === 'concept' ? undefined : latest.current.shotPrompts.find((shot) => String(shot.shot) === itemId)?.shotId);
    const open = (): OpenProject => ({
      path: latest.current.projectPath,
      records: (list) => records()[list] as any[],
      update,
      addUsage: (entries) => latest.current.setUsageLedger((previous) => addUsage(previous, entries)),
    });
    const apply = createRunApplier(open, (folder, changes: SavedChange[], usage) => writeLateResults(
      folder,
      [...changes, ...(usage.length ? [{ field: 'usageLedger', value: (previous: UsageLedger = { entries: [] }) => addUsage(previous, usage) }] : [])] as any,
      (shots) => latest.current.tidyShots(shots),
    ));
    // One change to a project at a time.
    let chain: Promise<unknown> = Promise.resolve();
    const serial = <T,>(work: () => Promise<T>): Promise<T> => { const next = chain.then(async () => { while (runBridge.switching) await new Promise((resolve) => setTimeout(resolve, 100)); return work(); }); chain = next.catch(() => {}); return next; };
    runBridge.idle = () => (runBridge.switching ? Promise.resolve() : chain);
    const isOpen = (folder: string) => samePath(latest.current.projectPath, folder);
    const read = async (folder: string) => (isOpen(folder) ? latest.current.parts() : savedParts(folder));
    /** Puts changed parts into the project: on screen and saved when it is open, else into its saved copy. */
    const write = async (folder: string, parts: ProjectParts, changed: string[]) => {
      if (!changed.length) return;
      if (!isOpen(folder)) return writeSavedParts(folder, parts, changed, (shots) => latest.current.tidyShots(shots));
      latest.current.replaceParts(parts, changed);
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (!(await latest.current.save())) throw new Error('The project could not be saved.');
    };
    const unspent = api.onSpent(({ items, provider, projectPath }: any) => recordSpend({ items, provider, project: projectPath }));
    const unask = api.onAsk(async ({ callId, kind, run, outputs, base, made, conflict }: any) => {
      try {
        if (kind === 'session') { api.answer({ callId, value: { ...getSessionSpend(), allowed: getAllowedUnpriced(), projectSpent: projectSpent(run.projectPath) } }); return; }
        if (kind === 'merge') {
          api.answer({ callId, value: await serial(async () => {
            // What is on screen is saved first; the answer is always the saved copy, so both sides name files the same way.
            if (isOpen(run.projectPath) && !(await latest.current.save())) throw new Error('The project could not be saved.');
            const result = mergeProject(base, made, await read(run.projectPath));
            await write(run.projectPath, result.parts, result.changed);
            return { current: await savedParts(run.projectPath), conflicts: result.conflicts };
          }) });
          return;
        }
        if (kind === 'resolve') {
          api.answer({ callId, value: await serial(async () => {
            const result = applyGenerated(await read(run.projectPath), conflict);
            if (!result.ok) return { ok: false, current: (result as { current: unknown }).current };
            await write(run.projectPath, (result as { parts: ProjectParts }).parts, [conflict.path[0]]);
            return { ok: true };
          }) });
          return;
        }
        if (kind === 'permit') {
          const decision = checkSpend({ provider: run.provider || undefined, runItems: 1, project: run.projectPath });
          if (decision.ok) recordSpend({ provider: run.provider || undefined, project: run.projectPath });
          api.answer({ callId, value: { ok: decision.ok, reason: decision.reason } });
          return;
        }
        const answer = await serial(() => apply(run.projectPath, outputs));
        // On screen is not yet on disk: save before the result counts as put into the project.
        if (samePath(latest.current.projectPath, run.projectPath)) {
          await new Promise((resolve) => setTimeout(resolve, 200));
          if (!(await latest.current.save())) throw new Error('The project could not be saved.');
        }
        api.answer({ callId, value: answer });
      } catch (error) {
        api.answer({ callId, error: error instanceof Error ? error.message : String(error) });
      }
    });
    const told = new Set<string>();
    const unchanged = api.onChanged((run: any) => {
      const key = `${run.runId}:${run.status}`;
      if (run.status !== 'needs-you' || told.has(key)) return;
      told.add(key);
      // Use the real project name when known; never call the open project "another project" (APP-1315).
      const isOpen = samePath(latest.current.projectPath, run.projectPath);
      const where = run.projectName ? ` in ${run.projectName}` : isOpen ? ' in this project' : run.projectPath ? ' in another project' : '';
      notify(`A run${where} is waiting for you: ${run.waitingReason}`, { tone: 'warning', sticky: true });
    });
    const sendLanes = () => api.setLanes({ image: getGenerationLanesFor('image'), video: getGenerationLanesFor('video') });
    sendLanes();
    const unlanes = subscribeGenerationLanes(sendLanes);
    return () => { unask(); unchanged(); unlanes(); unspent(); runBridge.save = null; runBridge.idle = null; };
  }, []);
};
