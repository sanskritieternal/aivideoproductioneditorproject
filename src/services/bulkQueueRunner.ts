// Runs the bulk queue: queued rows go through their route, a few at a time (runLimited), with
// pause, resume and stop. One run at a time for the whole app, so the page and the agent tools
// share it. Finished results are renamed 001_<prompt start>.<ext> and added to Media.
import type { MediaItem } from '../types';
import type { StudioToolContext } from '../mcp/toolModules';
import { bulkFileName, getBulkQueue, patchBulkRow, resultExtension, type BulkRow } from './bulkQueue.ts';
import { getBulkRoute } from './bulkQueueRoutes.ts';
import { runLimited } from './scriptFlow.ts';
import { checkSpend, recordSpend } from './spendGuard.ts';
import { knownUsageProvider, withUsageTag, type UsageTag } from '../utils/usageTracker.ts';
import { beginShotRun, stopShotRun, ShotStoppedError } from './shotRunControl.ts';
import { beginBatchGuard } from './batchGuard.ts';
import { classifyFailure, withProviderRetry, type FailureKind } from './providerFailure.ts';

export type BulkRunState = 'idle' | 'running' | 'paused' | 'stopping';

export type BulkRunHooks = {
  addMedia: (item: MediaItem) => void;
  /** When given and the "place on Timeline" setting is on, finished rows are appended in row order. */
  timeline?: StudioToolContext;
  /** Tests: replaces the provider call. */
  generate?: (row: BulkRow, onProgress: (message: string) => void, usage?: UsageTag) => Promise<MediaItem>;
  /** Tests: replaces the wait between tries. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
};

export type BulkRunResult = { done: number; failed: number; stopped: boolean; placed: number; firstError?: string };

let runState: BulkRunState = 'idle';
let progress = '';
const listeners = new Set<() => void>();
let resumeWaiters: Array<() => void> = [];
let runAbort: AbortController | null = null;

/** Rows the user is holding back in the run that is going (plan 99). They stay queued and are skipped until released; the run's end clears them. */
const heldRows = new Set<string>();
/** The run is waiting because every queued row left is held. */
let heldWait = false;
let version = 0;
const emit = () => { version += 1; listeners.forEach((listener) => listener()); };
const setRunState = (next: BulkRunState) => { runState = next; emit(); };

export const getBulkRunState = () => runState;
/** Read through a function so TypeScript does not narrow it across awaits. */
const current = (): BulkRunState => runState;
export const getBulkRunProgress = () => progress;
/** Changes on every update of the run, for a screen that shows per-row buttons. */
export const getBulkRunVersion = () => version;
export const bulkRowRunKey = (rowId: string) => `bulk:${rowId}`;

export const isBulkRowHeld = (rowId: string) => heldRows.has(rowId);
/** Keeps a queued row out of the run that is going until it is released. Returns false when no run is going. */
export const holdBulkRow = (rowId: string): boolean => {
  if (runState !== 'running' && runState !== 'paused') return false;
  if (heldRows.has(rowId)) return false;
  const row = getBulkQueue().rows.find((entry) => entry.id === rowId);
  if (!row || row.status !== 'queued') return false;
  heldRows.add(rowId);
  emit();
  return true;
};
export const releaseBulkRow = (rowId: string): boolean => {
  if (!heldRows.delete(rowId)) return false;
  if (heldWait && runState === 'paused') { heldWait = false; runState = 'running'; }
  emit();
  wake();
  return true;
};
/** Stops one row that is running now: the wait ends at once, its result is dropped, and the row goes back to queued. */
export const stopBulkRow = (rowId: string): boolean => stopShotRun(bulkRowRunKey(rowId));
export const subscribeBulkRun = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

const wake = () => { const waiters = resumeWaiters; resumeWaiters = []; waiters.forEach((resolve) => resolve()); };

/** Rows already running finish; no new row starts until resume. */
export const pauseBulkQueue = () => { if (runState === 'running') setRunState('paused'); };
export const resumeBulkQueue = () => { if (runState === 'paused') { setRunState('running'); wake(); } };
/** No new row starts; rows already running finish (a provider job cannot always be called back). */
/**
 * Stops waiting for the rows that are running right now, at once. A provider job cannot always be called back, so the provider may
 * still finish those rows and bill them; their results are lost here. Use Stop (no new rows) when you want to keep what is running.
 */
export const cancelRunningBulkRows = () => { runAbort?.abort(); stopBulkQueue(); };
export const stopBulkQueue = () => { if (runState === 'running' || runState === 'paused') { setRunState('stopping'); wake(); } };

const waitWhilePaused = async () => {
  while (current() === 'paused') await new Promise<void>((resolve) => resumeWaiters.push(resolve));
};

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

const NEEDS_ADVICE: FailureKind[] = ['auth', 'quota-exhausted', 'content-policy', 'bad-request'];
/** The provider's own message, with one line of advice when the failure is one the person can act on. */
const explainedError = (error: unknown): string => {
  const text = errorText(error);
  const failure = classifyFailure(error);
  return NEEDS_ADVICE.includes(failure.kind) && !text.includes(failure.nextStep) ? `${text} (${failure.summary} ${failure.nextStep})` : text;
};

const defaultGenerate = async (row: BulkRow, onProgress: (message: string) => void, usage?: UsageTag) => {
  const route = getBulkRoute(row.route);
  if (!route) throw new Error(`Unknown route "${row.route}". Choose a model for this row.`);
  if (route.kind !== row.kind) throw new Error(`${route.label} makes ${route.kind === 'video' ? 'videos' : 'images'}, but this row is ${row.kind === 'video' ? 'a video' : 'an image'} row.`);
  return route.generate(row, onProgress, usage);
};

/**
 * Runs the queued rows (or only `ids`). Resolves when the run ends; rows added while it runs are
 * picked up too. Throws if a run is already going.
 */
export const runBulkQueue = async (hooks: BulkRunHooks, options: { ids?: string[] } = {}): Promise<BulkRunResult> => {
  if (runState !== 'idle') throw new Error('The bulk queue is already running. Pause or stop it first.');
  setRunState('running');
  runAbort = new AbortController();
  const abortSignal = runAbort.signal;
  // The computer is held awake while rows run (no effect outside the desktop app).
  const releaseAwake = beginBatchGuard();
  const generate = hooks.generate || defaultGenerate;
  const results = new Map<string, MediaItem>();
  const attempted = new Set<string>();
  let done = 0;
  let failed = 0;
  let firstError: string | undefined;
  let submitted = 0;
  let spendStop: string | undefined;
  try {
    for (;;) {
      const waiting = getBulkQueue().rows.filter((row) => row.status === 'queued' && !attempted.has(row.id) && (!options.ids || options.ids.includes(row.id)));
      const todo = waiting.filter((row) => !heldRows.has(row.id));
      if (current() === 'stopping') break;
      if (!todo.length) {
        // Only held rows are left: wait for a release instead of ending the run.
        if (waiting.length > 0 && heldRows.size > 0) { heldWait = true; setRunState('paused'); await waitWhilePaused(); continue; }
        break;
      }
      todo.forEach((row) => attempted.add(row.id));
      await runLimited(todo, getBulkQueue().settings.concurrency, async (queued) => {
        await waitWhilePaused();
        if (current() === 'stopping') return;
        const row = getBulkQueue().rows.find((entry) => entry.id === queued.id);
        if (!row || row.status !== 'queued') return;
        // Held after this pass was planned: leave it queued for a later pass of this run.
        if (heldRows.has(row.id)) { attempted.delete(row.id); return; }
        // A spending limit stops the whole run: this row stays queued, nothing is sent for it.
        if (!spendStop) {
          const gate = checkSpend({ runItems: submitted, provider: row.route });
          if (!gate.ok) { spendStop = gate.reason || 'The spending limit was reached.'; firstError ??= spendStop; stopBulkQueue(); }
        }
        if (spendStop) return;
        submitted += 1;
        recordSpend({ provider: row.route });
        patchBulkRow(row.id, { status: 'running', error: undefined, attempts: row.attempts + 1 });
        progress = `Row ${row.number}: starting…`;
        emit();
        // Stop on this row (plan 99): see shotRunControl.ts. The provider job is cancelled only when this is the one open job.
        const rowRun = beginShotRun(bulkRowRunKey(row.id));
        try {
          const retries = getBulkQueue().settings.retries || 0;
          const item = await Promise.race([withProviderRetry(async (attempt) => {
            // A retry is a new submission: the spending limit holds for it too.
            if (attempt > 1) {
              const retryGate = checkSpend({ runItems: submitted, provider: row.route });
              if (!retryGate.ok) throw new Error(retryGate.reason || 'The spending limit was reached.');
              submitted += 1;
              recordSpend({ provider: row.route });
              patchBulkRow(row.id, { attempts: getBulkQueue().rows.find((entry) => entry.id === row.id)!.attempts + 1 });
            }
            // The ledger entries this try records are claimed for this row afterwards (plan 98 stage 3). The attempt number counts every try of
            // the row over all runs, so a later run of the same row is a new attempt and never a repeat of an old one.
            const tryNumber = getBulkQueue().rows.find((entry) => entry.id === row.id)?.attempts ?? attempt;
            // The tag is handed to the route, so a service that takes it records its entry with the row's scene, shot and job id itself:
            // that holds with several rows running at once. A service that does not take it is claimed after the call, which is only done
            // while this is the one open call (rows running together on such a service stay without a scene).
            return withUsageTag(
              { jobId: `bulk:${row.id}`, attempt: tryNumber, signal: typeof AbortSignal.any === 'function' ? AbortSignal.any([abortSignal, rowRun.signal]) : abortSignal, ...(row.sceneNumber !== undefined ? { sceneNumber: row.sceneNumber } : {}), ...(row.shot !== undefined ? { shot: row.shot } : {}) },
              (usage) => generate(row, (message) => { progress = `Row ${row.number}: ${message}`; emit(); }, usage),
              { provider: knownUsageProvider(row.route.split(':')[0]), model: row.route, kind: row.kind, unitLabel: row.kind === 'video' ? 'clip' : 'image' },
            );
          }, {
            maxAttempts: retries + 1,
            // The run's signal, plus this row's own: Stop on one row must also end the retries of that row (plan 99).
            signal: typeof AbortSignal.any === 'function' ? AbortSignal.any([abortSignal, rowRun.signal]) : abortSignal,
            sleep: hooks.sleep,
            onRetry: (failure, failedAttempt, waitMs) => { progress = `Row ${row.number}: ${failure.summary} Trying again in ${Math.round(waitMs / 1000)} s (try ${failedAttempt + 1} of ${retries + 1}).`; emit(); },
          }), rowRun.whenStopped.then((): never => { throw new ShotStoppedError(); })]);
          rowRun.throwIfStopped();
          const fileName = bulkFileName(row.number, row.prompt, resultExtension(item));
          const named: MediaItem = { ...item, name: fileName, prompt: item.prompt || row.prompt };
          hooks.addMedia(named);
          results.set(row.id, named);
          patchBulkRow(row.id, { status: 'done', resultUrl: named.url, mediaId: named.id, mediaType: named.type === 'image' ? 'image' : 'video', fileName, finishedAt: Date.now() });
          done += 1;
        } catch (error) {
          if (rowRun.isStopped()) {
            // The user stopped this row: it is neither done nor failed, and can be run again.
            patchBulkRow(row.id, { status: 'queued', error: 'Stopped. Run it again when you are ready.' });
            return;
          }
          failed += 1;
          firstError ??= explainedError(error);
          patchBulkRow(row.id, { status: 'error', error: explainedError(error), finishedAt: Date.now() });
        } finally {
          rowRun.end();
        }
      }, () => current() === 'stopping');
    }
    const stopped = current() === 'stopping';
    let placed = 0;
    if (hooks.timeline && getBulkQueue().settings.placeOnTimeline && results.size) {
      const { appendClipsInOrder } = await import('./cueTimeline.ts');
      const ordered = getBulkQueue().rows.filter((row) => results.has(row.id)).sort((a, b) => a.number - b.number);
      placed = appendClipsInOrder(hooks.timeline, ordered.map((row) => {
        const item = results.get(row.id)!;
        return item.duration ? item : { ...item, duration: item.type === 'image' ? 5 : row.seconds };
      }), 5).placed;
    }
    return { done, failed, stopped, placed, firstError };
  } finally {
    releaseAwake();
    progress = '';
    runAbort = null;
    heldRows.clear();
    heldWait = false;
    setRunState('idle');
    wake();
  }
};

/** Tests only. */
export const resetBulkRunnerForTests = () => { runAbort = null; runState = 'idle'; progress = ''; resumeWaiters = []; heldRows.clear(); heldWait = false; listeners.clear(); };
