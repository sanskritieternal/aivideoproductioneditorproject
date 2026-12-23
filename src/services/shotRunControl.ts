// Stop for one shot (plan 99).
//
// A shot being filmed or drawn registers a run here under "video:<shot>" or "image:<shot>". Stop on the shot card, or Stop on that
// shot inside a batch, ends the run: the handler reads isShotStopRequested after each provider call and drops the result, and the
// provider calls are cancelled where the provider allows it.
//
// Cancelling the calls themselves is only safe when one shot is running: providerFetch aborts every request of every registered
// signal, and a task can be tied to its shot only while it is the single open run (shotRunKey.ts). With two shots running at once Stop
// ends the wait and drops the result, and the other shot is left alone. A provider job already sent may still finish and be billed.

import { registerRunSignal } from './providerAbort.ts';
import { setSoleRunKey } from './shotRunKey.ts';
import { cancelTasksForRun } from './taskCenter.ts';

export type ShotRunKind = 'video' | 'image';
export const shotRunKey = (kind: ShotRunKind, shot: number | string): string => `${kind}:${shot}`;

type Run = { key: string; controller: AbortController; stopped: boolean; whenStopped: Promise<void>; markStopped: () => void };

const runs = new Map<string, Run>();
let unregister: (() => void) | null = null;
const listeners = new Set<() => void>();
let runningKeys: string[] = [];

const sync = () => {
  unregister?.();
  unregister = null;
  const live = [...runs.values()];
  if (live.length === 1) {
    setSoleRunKey(live[0].key);
    unregister = registerRunSignal(live[0].controller.signal);
  } else {
    setSoleRunKey(null);
  }
  runningKeys = live.map((run) => run.key);
  listeners.forEach((listener) => listener());
};

export class ShotStoppedError extends Error {
  constructor() { super('Stopped.'); this.name = 'ShotStoppedError'; }
}
/** The person closed the word rules review: nothing was sent, so nothing is counted as an attempt. */
export class NotSentError extends ShotStoppedError {
  constructor() { super(); this.message = 'Nothing was sent: the word rules window was closed.'; }
}
export const isShotStoppedError = (error: unknown): boolean => error instanceof ShotStoppedError;

export type ShotRun = {
  key: string;
  signal: AbortSignal;
  /** True once Stop was pressed for this run (a later run of the same shot is not affected). */
  isStopped: () => boolean;
  /** Throws ShotStoppedError when this run was stopped; call it after each provider call, before a result is saved. */
  throwIfStopped: () => void;
  /** Resolves when this run is stopped, so the caller can stop waiting at once even when the provider cannot be cancelled. */
  whenStopped: Promise<void>;
  end: () => void;
};

/** Opens a run for a shot. A second run under the same key replaces the first (the first one's end() then does nothing). */
export const beginShotRun = (key: string): ShotRun => {
  let markStopped: () => void = () => undefined;
  const whenStopped = new Promise<void>((resolve) => { markStopped = resolve; });
  const run: Run = { key, controller: new AbortController(), stopped: false, whenStopped, markStopped };
  runs.set(key, run);
  sync();
  return {
    key,
    signal: run.controller.signal,
    isStopped: () => run.stopped,
    throwIfStopped: () => { if (run.stopped) throw new ShotStoppedError(); },
    whenStopped,
    end: () => {
      if (runs.get(key) !== run) return;
      runs.delete(key);
      sync();
    },
  };
};

/** Stops a shot's run now. Returns false when that shot has no run open or it was already stopped. */
export const stopShotRun = (key: string): boolean => {
  const run = runs.get(key);
  if (!run || run.stopped) return false;
  run.stopped = true;
  run.markStopped();
  // The provider cancel first (it sends its own request); then the open requests of the run are aborted.
  try { cancelTasksForRun(key); } catch { /* a task that cannot be cancelled is still dropped below */ }
  run.controller.abort();
  listeners.forEach((listener) => listener());
  return true;
};

export const isShotRunOpen = (key: string): boolean => runs.has(key);
export const isShotStopRequested = (key: string): boolean => Boolean(runs.get(key)?.stopped);

export const subscribeShotRuns = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const getRunningShotKeys = (): string[] => runningKeys;
