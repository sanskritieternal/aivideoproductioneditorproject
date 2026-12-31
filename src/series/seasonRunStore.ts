/**
 * The state of the season run, kept outside the page (plan 108, stage 11). The autonomous run needs the Project work page, so the Series page is
 * left while a run goes on; the run keeps going and the page shows it again when you come back.
 */
import { createRun, type RunOptions, type RunReport, type RunStatus, type RunStepFn, type SeasonRun, type Waiting } from './seasonRun.ts';

export type RunView = { seriesId: string; status: RunStatus; log: string; waiting: Waiting | null; report: RunReport | null; spent: number; episodes: number; cap: number };
export const IDLE_RUN: RunView = { seriesId: '', status: 'ready', log: 'Not started.', waiting: null, report: null, spent: 0, episodes: 0, cap: 0 };

let view: RunView = IDLE_RUN;
let instance: SeasonRun | null = null;
let note = '';
const listeners = new Set<() => void>();
const set = (patch: Partial<RunView>) => { view = { ...view, ...patch }; listeners.forEach((listener) => listener()); };

export const subscribeRun = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getRunView = (): RunView => view;
/** A line about the cost of the step that is running or ran last; it is added to the outcome line. */
export const sayRun = (log: string): void => { note = log; set({ log }); };

const drive = async (step: RunStepFn): Promise<void> => {
  const current = instance;
  if (!current) return;
  set({ status: 'running' });
  const last = await current.go(step);
  const report = current.report();
  const outcome = last === 'finished' ? `Finished. ${report.done.length} of ${view.episodes} episodes made.` : last === 'cap' ? 'Stopped at the limit. Raise the limit and press Resume.' : last === 'waiting' ? 'Waiting for your OK.' : 'Stopped.';
  set({ status: last, waiting: current.waiting(), spent: current.cost(), report, log: note ? `${outcome} ${note}` : outcome });
};

/** Starts a run. Throws the plain message when there is no limit. */
export const startRun = (seriesId: string, options: RunOptions, step: RunStepFn): void => {
  instance = createRun(options);
  note = '';
  set({ ...IDLE_RUN, seriesId, episodes: options.episodes.length, cap: options.cap, log: 'Starting.' });
  void drive(step);
};
export const resumeRun = (step: RunStepFn, newCap?: number): void => { instance?.resume(newCap); if (newCap && newCap > 0) set({ cap: Math.max(newCap, getRunView().cap) }); void drive(step); };
export const stopRun = (): void => { instance?.stop(); set({ log: 'Stopping after the step that is running.' }); };
