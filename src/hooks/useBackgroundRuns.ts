// Connects the app to background runs (plan 109). In the editor window it answers for spending and applies results; in a run
// window it does the work of one run.
import { useEffect, useRef } from 'react';
import type { ShotPrompt, ReferenceItem, MediaItem, UsageLedger } from '../types';
import { createRunApplier, samePath, type OpenProject, type SavedChange } from '../services/runEditor.ts';
import { createQuestionTrap, createRunWorker, type RunWorkerHost } from '../services/runWorker';
import { runBridge } from '../services/runBridge.ts';
import { checkSpend, recordSpend } from '../services/spendGuard';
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
      const ready = api.workerInfo().then((info: any) => ({ info, worker: createRunWorker({ openProject: (folder) => latest.current.openProject(folder), projectPath: () => latest.current.projectPath, showPage: (page) => latest.current.showPage(page), records, update }, info, trap) }));
      const unkept = onJobKept((job) => { if (inFlight.size) api.reportRequest({ provider: job.provider, id: job.requestId }); });
      const unexecute = api.onExecute(async ({ callId, jobId, itemId }: { callId: number; jobId: string; itemId: string }) => {
        inFlight.add(jobId);
        try { api.answer({ callId, value: await (await ready).worker.execute({ jobId, itemId }) }); }
        catch (error) { api.answer({ callId, error: error instanceof Error ? error.message : String(error) }); }
        finally { inFlight.delete(jobId); }
      });
      const unabort = api.onAbort(async ({ itemId }: { itemId: string }) => {
        const { info } = await ready;
        stopShotRun(shotRunKey(info.type === 'filming' ? 'video' : 'image', itemId));
      });
      api.workerReady();
      return () => { unexecute(); unabort(); unkept(); };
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
    const unask = api.onAsk(async ({ callId, kind, run, outputs }: any) => {
      try {
        if (kind === 'permit') {
          const decision = checkSpend({ provider: run.provider || undefined, runItems: 1 });
          if (decision.ok) recordSpend({ provider: run.provider || undefined });
          api.answer({ callId, value: { ok: decision.ok, reason: decision.reason } });
          return;
        }
        const answer = await apply(run.projectPath, outputs);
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
      notify(`A run in ${run.projectName || 'another project'} is waiting for you: ${run.waitingReason}`, { tone: 'warning', sticky: true });
    });
    const sendLanes = () => api.setLanes({ image: getGenerationLanesFor('image'), video: getGenerationLanesFor('video') });
    sendLanes();
    const unlanes = subscribeGenerationLanes(sendLanes);
    return () => { unask(); unchanged(); unlanes(); runBridge.save = null; };
  }, []);
};
