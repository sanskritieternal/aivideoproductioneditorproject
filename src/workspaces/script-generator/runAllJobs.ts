// Run all goes on when the wizard is closed, so what it is doing lives here, not in the page (audit F-0071).

import type { RunAllStopKind } from '../../scriptgen/runAll.ts';

export type RunAllResult = { kind: RunAllStopKind; text: string; target?: string };
export type RunAllJob = { running: boolean; progress: string; result: RunAllResult | null; shown: boolean; stop: () => void };
export type RunAllTools = { progress: (text: string) => void; cancelled: () => boolean };

const jobs = new Map<string, RunAllJob>();
const listeners = new Set<() => void>();
const set = (id: string, patch: Partial<RunAllJob>) => {
  const job = jobs.get(id);
  if (!job) return;
  jobs.set(id, { ...job, ...patch });
  listeners.forEach((listener) => listener());
};

export const getRunAllJob = (id: string): RunAllJob | null => jobs.get(id) ?? null;
export const subscribeRunAllJobs = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const markRunAllShown = (id: string): void => { set(id, { shown: true }); };

/** Starts the job of a film. Returns false, and does nothing, while that film already has one running. */
export const startRunAllJob = (id: string, work: (tools: RunAllTools) => Promise<RunAllResult>): boolean => {
  if (jobs.get(id)?.running) return false;
  let stopped = false;
  jobs.set(id, { running: true, progress: 'Starting…', result: null, shown: false, stop: () => { stopped = true; set(id, { progress: 'Stopping after this step…' }); } });
  listeners.forEach((listener) => listener());
  const end = (result: RunAllResult) => set(id, { running: false, progress: '', result });
  void work({ progress: (text) => set(id, { progress: text }), cancelled: () => stopped })
    .then(end, (error) => end({ kind: 'failed', text: error instanceof Error ? error.message : String(error) }));
  return true;
};
