import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CHECKPOINTS_LOADED_EVENT } from '../services/projectQueueFiles';
import { checkSpend, recordSpend, isPaidKind } from '../services/spendGuard';
import { shotRunKey, stopShotRun, type ShotRunKind } from '../services/shotRunControl';
import {
  createBatchRun, createStartGate, isRateLimitFailure, planBatchQueue, describeBatchProgress, checkpointFromSnapshot, unresolvedFailures, isBatchSettled, saveBatchCheckpoint, loadBatchCheckpoint, pendingFromCheckpoint, resumeFromCheckpoint, suggestNextStep,
  batchItemState, type BatchItemState, type StartGate, type BatchCheckpoint, type BatchFailure, type BatchItem, type BatchItemResult, type BatchPlanMode, type BatchPlanOptions, type BatchRun, type BatchSnapshot,
} from '../services/batchRun';
import { dismissFailedCallsSince, dismissFailedTasksForBatch, startTask, type TaskHandle, type TaskKind } from '../services/taskCenter';
import { confirmAction, dismissNoticesByKey, notify } from '../services/appDialogs';
import { readableProviderError } from '../services/providerErrorText';
import { recordError } from '../services/errorLog';
import { AUTONOMOUS_LOCK_REASON, isAutonomousLocked } from '../services/autonomousLock';
import { setBatchFailures } from '../services/batchFailures';
import { generationSlotsFor } from '../services/generationSlots';
import { batchPages } from '../services/batchPages';
import { createRemoteBatchRun } from '../services/remoteBatchRun.ts';
import { runBridge } from '../services/runBridge.ts';
import { beginBatchGuard, freeBytesFor } from '../services/batchGuard';
import { estimateInputsForQueue, recordCostEstimates } from '../utils/costEstimates';
import { checkDisk, describeEstimate, estimateBatch, pricePerItem, recordItemSeconds, setPricePerItem, formatBytes, formatSeconds } from '../services/batchEstimate';

// A batch keeps going when the user leaves the page, so the run itself lives outside React,
// one per project and page. The page subscribes to it while it is on screen.
type Live = {
  /** Stopped because its project was left: the waiting items stay in the checkpoint for Resume. */
  held: boolean;
  /** The run works in a background window (plan 109): leaving the project does not stop it. */
  remote?: boolean;
  run: BatchRun | null;
  snapshot: BatchSnapshot | null;
  lastFailed: BatchFailure[];
  mode: BatchPlanMode | null;
  /** The page closed a held batch itself because nothing was left to do. */
  settled: boolean;
  runItem: (id: string) => Promise<BatchItemResult>;
  labelOf: (id: string) => string;
  task: TaskHandle | null;
  /** Releases the keep-awake hold taken when the batch started. */
  endGuard: (() => void) | null;
  listeners: Set<() => void>;
  /** One start at a time: a start waits on its confirmation dialog, and a second one must not slip in meanwhile. */
  gate: StartGate;
};
const live = new Map<string, Live>();
const liveFor = (key: string): Live => {
  let entry = live.get(key);
  if (!entry) {
    entry = { run: null, snapshot: null, lastFailed: [], mode: null, settled: false, runItem: async () => false, labelOf: (id) => id, task: null, endGuard: null, listeners: new Set(), gate: createStartGate(), held: false };
    live.set(key, entry);
  }
  return entry;
};

export type BatchNouns = { one: string; many: string };

export type UseBatchRunOptions = {
  page: string;
  projectKey: string;
  items: BatchItem[];
  /** For video batches: how many seconds each item will be filmed for, so the cost is priced clip by clip (APP-933). Left out: the listed price of a 5 s clip. */
  secondsOf?: (id: string) => number;
  runItem: (id: string) => Promise<BatchItemResult>;
  parallel?: number;
  /** Called when the batch is about to try an item again after a failure that may pass (a rate limit, a timeout). */
  onItemRetry?: (id: string, error?: string) => void;
  /** True when `parallel` comes from the "generations at the same time" setting: the batch bar then shows the control for it. */
  sharedLanes?: boolean;
  /** Project Setup: stop and tell me, instead of using fewer lanes, when the provider says too many at once. */
  stopOnRateLimit?: boolean;
  /** The item (an id from `items`) that has to finish before this one starts, such as the clip before a chained shot. */
  dependsOn?: (id: string) => string | null | undefined;
  nouns: BatchNouns;
  /** Verb for the task centre and notices, e.g. "Storyboard" or "Filming". */
  title: string;
  kind: TaskKind;
  provider?: string;
  /** The render behind each item checks and counts the money itself (the Concept pictures), so the batch only holds its item limits. */
  countsInside?: boolean;
  workspaceId?: string;
  open?: () => void;
  /** The project folder, to read free disk space before a batch. */
  folderPath?: string | null;
  /** A question to put to the user before these items run. Return false to stop the batch. */
  beforeStartAsk?: (queue: string[]) => Promise<boolean>;
  /** Something to warn about before these items run. A warning always asks for confirmation. */
  beforeStart?: (queue: string[]) => string | null;
  /** Try an item again this many times when it failed for a reason that may pass (timeout, busy server) before it counts as failed. */
  retries?: number;
  /** Pause by itself after this many failed items in a row (default 3). */
  pauseAfterFailures?: number;
  /**
   * Saves the estimate with the project (APP-822). Given the id of a queued item it returns the scene and shot to save the estimate for,
   * or null to skip it. Only an estimate from the app's price list is saved (a price the user typed has no known currency).
   */
  estimateTarget?: (id: string) => { sceneNumber?: number; shot: number } | null;
  /** When the items are shots: what each one makes, so stopping a running item also stops its provider job (plan 99). */
  shotKind?: ShotRunKind;
  /** Called when the whole batch ran to its end (not stopped); what the page does next, such as building the soundtrack after filming. */
  onFinished?: (end: { completed: string[]; failed: BatchFailure[] }) => void;
};

const ACTIVE: BatchSnapshot['status'][] = ['running', 'pausing', 'paused', 'stopping'];
/** Ask before a run this large, or before any run that redoes finished items. */
const CONFIRM_FROM = 20;

const running = (entry: Live) => Boolean(entry.snapshot && ACTIVE.includes(entry.snapshot.status));
export const hasRunningBatch = (): boolean => [...live.values()].some(running);

/**
 * Another project is being opened: every batch of this one stops sending. Items not yet sent stay in its checkpoint, so Resume
 * finds them when it is opened again; items already sent finish and are saved into it. Returns how many wait.
 */
export const holdBatchesOf = (projectKey: string): number => {
  let waiting = 0;
  for (const [key, entry] of live) {
    if (!key.startsWith(`${projectKey}|`) || entry.remote || !running(entry) || !entry.snapshot) continue;
    const page = key.slice(projectKey.length + 1);
    const { pending, mode, total, completed, failed } = entry.snapshot;
    entry.held = true;
    entry.run?.stop();
    if (pending.length) saveBatchCheckpoint({ page, projectKey, mode, total, pending: [...pending], completed, failed, savedAt: Date.now() }, page, projectKey);
    waiting += pending.length;
  }
  return waiting;
};

export const useBatchRun = (options: UseBatchRunOptions) => {
  const { page, projectKey, items, nouns, title } = options;
  const key = `${projectKey}|${page}`;
  const entry = liveFor(key);
  const [, setVersion] = useState(0);
  const [checkpoint, setCheckpoint] = useState<BatchCheckpoint | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const startRef = useRef<(mode: BatchPlanMode, planOptions?: BatchPlanOptions) => Promise<boolean>>(async () => false);

  // The run calls whatever the page's handlers are right now, not the ones from when it started.
  entry.runItem = options.runItem;
  batchPages.set(page, () => optionsRef.current);
  const labels = useMemo(() => new Map(items.map((item) => [item.id, item.label])), [items]);
  entry.labelOf = (id) => labels.get(id) || id;

  useEffect(() => {
    const listener = () => setVersion((value) => value + 1);
    entry.listeners.add(listener);
    return () => { entry.listeners.delete(listener); };
  }, [entry]);

  // A batch cut short by closing the editor left a checkpoint behind.
  useEffect(() => {
    const look = () => {
      const snapshot = liveFor(key).snapshot;
      setCheckpoint(snapshot && ACTIVE.includes(snapshot.status) ? null : loadBatchCheckpoint(page, projectKey));
    };
    look();
    // The project's own checkpoint file is read a moment after the project opens (see App); look again when it has been.
    window.addEventListener(CHECKPOINTS_LOADED_EVENT, look);
    return () => window.removeEventListener(CHECKPOINTS_LOADED_EVENT, look);
  }, [key, page, projectKey]);

  const snapshot = entry.snapshot;
  const active = Boolean(snapshot && ACTIVE.includes(snapshot.status));
  const noun = (count: number) => (count === 1 ? nouns.one : nouns.many);

  // A batch held after failures stays "Paused" even when the user then made every missing item by
  // hand. Once nothing is left to run, close it so the page shows the normal controls again.
  const settledNow = isBatchSettled(items);
  useEffect(() => {
    const target = liveFor(key);
    if (!settledNow || !target.run || target.settled) return;
    if (target.mode !== 'remaining' && target.mode !== 'failed') return;
    if (target.snapshot?.status !== 'paused') return;
    target.settled = true;
    target.run.stop();
  }, [key, settledNow, snapshot?.status, entry]);

  const launch = useCallback((queue: string[], mode: BatchPlanMode, carried?: { completed: string[]; failed: BatchFailure[] }) => {
    const target = liveFor(key);
    const current = optionsRef.current;
    const total = queue.length + (carried?.completed.length || 0) + (carried?.failed.length || 0);
    const announce = () => target.listeners.forEach((listener) => listener());
    const projectId = current.projectKey || 'unsaved';
    target.lastFailed = [];
    target.mode = mode;
    target.settled = false;
    // A new batch starts with a clean page, keeping the failures a resumed batch already had.
    setBatchFailures(current.page, carried?.failed || []);
    // Only the last run counts: the previous run's finish notice and failed toolbar record go (APP-868). A resumed batch keeps its own failures above.
    dismissNoticesByKey(`batch:${current.page}`);
    dismissFailedTasksForBatch({ key: `project:${projectId}:batch:${current.page}`, kind: current.kind });
    target.task = startTask({
      key: `project:${projectId}:batch:${current.page}`,
      label: `${current.title} · ${total} ${total === 1 ? current.nouns.one : current.nouns.many}`,
      kind: current.kind,
      provider: current.provider,
      projectId,
      workspaceId: current.workspaceId,
      originLabel: `Project · ${current.title}`,
      progress: 0,
      message: `0 of ${total}`,
      cancel: () => target.run?.stop(),
      cancelLabel: 'Stop batch',
      cancelMessage: `${current.title} batch stopped. A job already sent to the provider may still finish.`,
      open: current.open,
    });
    // Several refusals can arrive together: one notice for the number the batch settles on.
    let laneNoticeTimer: ReturnType<typeof setTimeout> | null = null;
    const logged = new Set((carried?.failed || []).map((failure) => failure.id));
    const api = !runBridge.isWorker && current.projectKey ? (window as any).electron?.runs : undefined;
    const settings: Parameters<typeof createBatchRun>[0] = {
      queue, mode, total, parallel: current.parallel, dependsOn: current.dependsOn,
      // Batches that use the "At the same time" number share a pool of places for their kind of work (pictures or clips), so a Concept and a Storyboard batch together stay within the plan.
      slots: current.sharedLanes ? generationSlotsFor(current.kind) : undefined,
      stopOnRateLimit: current.stopOnRateLimit,
      onLanes: (lanes, reason) => {
        if (laneNoticeTimer) clearTimeout(laneNoticeTimer);
        laneNoticeTimer = setTimeout(() => {
          laneNoticeTimer = null;
          notify(reason === 'backoff'
            ? `${current.title}: the provider said too many at once, so it now makes ${lanes} at a time. It goes back up after a few good ones.`
            : `${current.title}: back to ${lanes} at a time.`, { tone: reason === 'backoff' ? 'warning' : 'info' });
        }, 1500);
      },
      // Paid kinds are held to the spending limits (spendGuard); each submission, retries included, counts as one item.
      spendCheck: isPaidKind(current.kind) ? (started) => checkSpend({ runItems: started, provider: current.countsInside ? undefined : current.provider }) : undefined,
      onAttempt: isPaidKind(current.kind) && !current.countsInside ? () => recordSpend({ provider: current.provider }) : undefined,
      retries: current.retries, pauseAfterFailures: current.pauseAfterFailures,
      onRetry: (id, attempt, error) => {
        // The refused try is not a failure the person needs to see: drop its record from the failed count, and let the page clear its error.
        dismissFailedCallsSince({ kind: current.kind, since: Date.now() - 3000 });
        current.onItemRetry?.(id, error);
        const total = current.retries || 0;
        // A refused clip waits for a free place (the plan is full); any other failure is tried again after a short delay.
        target.task?.update({ message: isRateLimitFailure(error)
          ? `${target.labelOf(id)} is waiting for a free place at the provider${error ? ` · ${error}` : ''}`
          : `Retrying ${target.labelOf(id)} (try ${attempt + 1} of ${total + 1})${error ? ` · ${error}` : ''}` });
      },
      completed: carried?.completed, failed: carried?.failed,
      abortItem: (id) => { if (current.shotKind) stopShotRun(shotRunKey(current.shotKind, id)); },
      runItem: async (id) => {
        const began = Date.now();
        const result = await target.runItem(id);
        const ok = typeof result === 'boolean' ? result : result.ok;
        if (ok) recordItemSeconds(current.page, (Date.now() - began) / 1000);
        return result;
      },
      onChange: (next) => {
        target.snapshot = next;
        setBatchFailures(current.page, next.failed);
        next.failed.filter((failure) => !logged.has(failure.id)).forEach((failure) => {
          logged.add(failure.id);
          recordError({ source: current.title, reason: failure.error || 'No reason was reported.', project: projectId, shot: target.labelOf(failure.id), model: current.provider });
        });
        if (!target.held && !target.remote) saveBatchCheckpoint(checkpointFromSnapshot(next, current.page, current.projectKey), current.page, current.projectKey);
        const handled = next.completed.length + next.failed.length + next.stopped.length;
        const words = describeBatchProgress(next, target.labelOf);
        target.task?.update({
          progress: next.total ? handled / next.total : 0,
          message: next.status === 'paused' ? `Paused · ${words}` : next.status === 'pausing' ? `Pausing after the current item · ${words}` : words,
        });
        if (next.status === 'paused' && next.pauseReason) {
          const recent = next.failed.slice(-3);
          const names = recent.map((failure) => target.labelOf(failure.id)).join(', ');
          const reason = recent[recent.length - 1]?.error;
          const readableReason = reason ? readableProviderError(reason).message : '';
          const retried = current.retries ? ` after ${current.retries} ${current.retries === 1 ? 'retry' : 'retries'}` : '';
          const failedIds = next.failed.map((failure) => failure.id);
          const actions = [
            { label: 'Resume, skip failed', onSelect: () => target.run?.resume() },
            ...(failedIds.length > 0 ? [{
              label: `Retry only the ${failedIds.length} failed`,
              onSelect: () => {
                // Ends this batch (what is done is kept) and films just the failed items again.
                target.run?.stop();
                setTimeout(() => { void startRef.current('failed', { failedIds }); }, 0);
              },
            }] : []),
          ];
          notify(`${current.title} paused: ${next.pauseReason}${retried ? ` (tried again${retried})` : ''}${names ? ` Failed: ${names}.` : ''}${readableReason ? ` Reason: ${readableReason}` : ''}\nNext step: ${suggestNextStep(reason || next.pauseReason, current.kind)}\nOpen "${next.failed.length} failed" on the page for the full list.`, {
            tone: 'warning',
            sticky: true,
            key: `batch:${current.page}`,
            actions,
          });
        }
        announce();
      },
    };
    target.remote = Boolean(api);
    const run = api
      ? createRemoteBatchRun({
        ...api,
        // The run window reads the project from disk, so what is on screen is saved first.
        start: async (request: unknown) => {
          if (runBridge.save && !(await runBridge.save())) throw new Error('The project could not be saved.');
          return api.start(request);
        },
      }, {
        projectPath: current.projectKey, type: current.page, provider: current.provider,
        items: queue.map((id) => {
          const upstream = current.dependsOn?.(id);
          return { itemId: id, shotId: runBridge.shotIdOf(current.page, id), label: target.labelOf(id), dependsOn: upstream && queue.includes(upstream) ? upstream : undefined };
        }),
      }, mode, settings.onChange!, (message) => notify(`${current.title} did not start: ${message}`, { tone: 'warning' }))
      : createBatchRun(settings);
    target.run = run;
    target.held = false;
    target.endGuard?.();
    target.endGuard = beginBatchGuard();
    setCheckpoint(null);
    // The background run keeps its own record, so a checkpoint of an earlier in-window run goes.
    if (api) saveBatchCheckpoint(null, current.page, current.projectKey);
    void run.start().then((end) => {
      target.endGuard?.();
      target.endGuard = null;
      target.lastFailed = end.failed;
      const made = end.completed.length;
      const summary = `${made} ${made === 1 ? current.nouns.one : current.nouns.many} done`
        + (end.failed.length ? `, ${end.failed.length} failed` : '')
        + (end.stopped.length ? `, ${end.stopped.length} stopped` : '')
        + (end.status === 'stopped' && end.pending.length ? `, ${end.pending.length} not started` : '');
      if (end.status === 'stopped' && target.settled) target.task?.complete(summary);
      else if (end.status === 'stopped') target.task?.cancel();
      else if (end.failed.length) target.task?.fail(`${current.title}: ${summary}.`);
      else target.task?.complete(summary);
      target.task = null;
      const finishKey = `batch:${current.page}`;
      if (target.settled) notify(`${current.title}: every ${current.nouns.one} now has a result.`, { tone: 'success', key: finishKey });
      else notify(`${current.title} ${end.status === 'stopped' ? 'stopped' : 'finished'}: ${summary}.`, { tone: end.failed.length ? 'warning' : 'success', key: finishKey });
      announce();
      if (end.status === 'finished' && end.completed.length > 0) {
        try { current.onFinished?.({ completed: end.completed, failed: end.failed }); } catch (error) { console.warn('The after-batch step failed.', error); }
      }
    });
  }, [key]);

  const startUnlocked = useCallback(async (mode: BatchPlanMode, planOptions: BatchPlanOptions = {}) => {
    const target = liveFor(key);
    if (target.snapshot && ACTIVE.includes(target.snapshot.status)) return false;
    const current = optionsRef.current;
    if (isAutonomousLocked()) { notify(AUTONOMOUS_LOCK_REASON, { tone: 'info' }); return false; }
    const plan = planBatchQueue(current.items, mode, { ...planOptions, failedIds: planOptions.failedIds || target.lastFailed.map((failure) => failure.id) });
    if (plan.queue.length === 0) {
      notify(plan.blocked.length
        ? `Nothing can run: ${plan.blocked.length} ${plan.blocked.length === 1 ? current.nouns.one : current.nouns.many} blocked. ${plan.blocked[0].label}: ${plan.blocked[0].reason}`
        : mode === 'remaining' ? `Every ${current.nouns.one} already has a result. Use Regenerate to make new versions.` : `No ${current.nouns.many} to run.`,
        { tone: 'info' });
      return false;
    }
    if (current.beforeStartAsk && !(await current.beforeStartAsk(plan.queue))) return false;
    const warning = current.beforeStart?.(plan.queue) || '';
    const queueSeconds = current.secondsOf && current.kind === 'video' ? plan.queue.map((id) => current.secondsOf!(id)) : undefined;
    const estimate = estimateBatch({ page: current.page, kind: current.kind, items: plan.queue.length, parallel: current.parallel, provider: current.provider, itemSeconds: queueSeconds });
    const verdict = checkDisk(estimate.bytes, await freeBytesFor(current.folderPath));
    if (warning || verdict.level === 'short' || verdict.level === 'tight' || plan.redoCount > 0 || plan.queue.length >= CONFIRM_FROM) {
      const count = plan.queue.length;
      const lines = [
        warning,
        verdict.message,
        describeEstimate(estimate),
        `${count} ${count === 1 ? current.nouns.one : current.nouns.many} will be generated${current.provider ? ` with ${current.provider}` : ''}. Each one spends provider credits.`,
        plan.redoCount > 0 ? `${plan.redoCount} already ${plan.redoCount === 1 ? 'has' : 'have'} a result: a new version is made and the current one stays in the version list.` : '',
        plan.blocked.length ? `${plan.blocked.length} cannot run and will be skipped (first: ${plan.blocked[0].label}: ${plan.blocked[0].reason}).` : '',
        'You can pause or stop at any time.',
      ].filter(Boolean);
      const agreed = await confirmAction(lines.join('\n\n'), { title: `${current.title}: start this batch?`, confirmLabel: `Start ${count}` });
      if (!agreed) return false;
    } else if (plan.blocked.length) {
      notify(`${plan.blocked.length} skipped: ${plan.blocked[0].label}: ${plan.blocked[0].reason}`, { tone: 'info' });
    }
    // The dialog above can stay open a long time; look again, because a batch may have started meanwhile (a resumed one).
    if (target.snapshot && ACTIVE.includes(target.snapshot.status)) return false;
    if (current.estimateTarget) {
      recordCostEstimates(estimateInputsForQueue({ page: current.page, kind: current.kind, queue: plan.queue, source: estimate.costSource, itemPrice: estimate.itemPrice, itemPrices: estimate.itemPrices, itemSeconds: queueSeconds, target: current.estimateTarget }));
    }
    launch(plan.queue, mode);
    return true;
  }, [key, launch]);

  const start = useCallback((mode: BatchPlanMode, planOptions: BatchPlanOptions = {}) => (
    liveFor(key).gate.run(() => startUnlocked(mode, planOptions), false)
  ), [key, startUnlocked]);
  startRef.current = start;

  const checkpointLeft = useMemo(() => (checkpoint ? pendingFromCheckpoint(checkpoint, items) : []), [checkpoint, items]);

  const resumeCheckpoint = useCallback(() => {
    if (!checkpoint) return;
    const target = liveFor(key);
    if (target.gate.isBusy() || (target.snapshot && ACTIVE.includes(target.snapshot.status))) return;
    const plan = resumeFromCheckpoint(checkpoint, optionsRef.current.items);
    if (plan.queue.length === 0) { saveBatchCheckpoint(null, page, projectKey); setCheckpoint(null); return; }
    launch(plan.queue, checkpoint.mode, { completed: plan.completed, failed: plan.failed });
  }, [checkpoint, key, launch, page, projectKey]);

  const discardCheckpoint = useCallback(() => {
    saveBatchCheckpoint(null, page, projectKey);
    setCheckpoint(null);
  }, [page, projectKey]);

  return {
    snapshot,
    active,
    lastFailed: active ? [] : unresolvedFailures(entry.lastFailed, items),
    /** Every item that failed in the running batch, or in the last one, with the reason. Fixed ones drop off. */
    failures: unresolvedFailures(active ? snapshot?.failed || [] : entry.lastFailed, items).map((failure) => ({ id: failure.id, label: entry.labelOf(failure.id), error: failure.error })),
    checkpoint: active || checkpointLeft.length === 0 ? null : checkpoint,
    checkpointLeft: checkpointLeft.length,
    progressText: snapshot ? describeBatchProgress(snapshot, entry.labelOf) : '',
    provider: options.provider,
    /** True when the batch bar should show the "at once" control (the number of lanes comes from the shared setting). */
    sharedLanes: Boolean(options.sharedLanes),
    /** Time, disk and cost for a number of items, for a line next to the start button. */
    estimateFor: (count: number) => {
      // The line next to the start button knows how many clips are left, not which: use the average length of all of them.
      const every = options.secondsOf && options.kind === 'video' ? options.items.map((item) => options.secondsOf!(item.id)).filter((value) => Number.isFinite(value) && value > 0) : [];
      const average = every.length ? every.reduce((sum, value) => sum + value, 0) / every.length : null;
      const estimate = estimateBatch({ page, kind: options.kind, items: count, parallel: options.parallel, provider: options.provider, itemSeconds: average === null ? undefined : Array.from({ length: Math.max(0, count) }, () => average) });
      const bits = [`${count} ${count === 1 ? nouns.one : nouns.many}`, formatSeconds(estimate.seconds)];
      if (estimate.bytes > 0) bits.push(formatBytes(estimate.bytes));
      if (estimate.cost !== null) bits.push(estimate.costSource === 'listed' ? (options.provider?.startsWith('ep-') ? `estimate about $${estimate.cost} by model name; your endpoint may charge differently` : `estimate about $${estimate.cost}`) : `cost ${estimate.cost}`);
      return bits.join(' · ');
    },
    price: pricePerItem(options.provider),
    setPrice: (value: number | null) => { if (options.provider) setPricePerItem(options.provider, value); setVersion((v) => v + 1); },
    noun,
    start,
    pause: () => entry.run?.pause(),
    resume: () => entry.run?.resume(),
    stop: () => entry.run?.stop(),
    /** Stops one item (plan 99): a waiting one leaves the queue, a running one is cancelled. Returns false when it is not in the batch. */
    stopItem: (id: string) => entry.run?.stopItem(id) ?? false,
    /** Keeps a waiting item out of the queue until it is released. */
    holdItem: (id: string) => entry.run?.holdItem(id) ?? false,
    releaseItem: (id: string) => entry.run?.releaseItem(id) ?? false,
    /** The same for a set of items, such as the shots of one scene. Returns how many changed. */
    stopItems: (ids: string[]) => ids.filter((id) => entry.run?.stopItem(id)).length,
    holdItems: (ids: string[]) => ids.filter((id) => entry.run?.holdItem(id)).length,
    releaseItems: (ids: string[]) => ids.filter((id) => entry.run?.releaseItem(id)).length,
    /** Where an item is in the running batch, for the buttons on its card. */
    itemState: (id: string): BatchItemState => batchItemState(active ? snapshot : null, id),
    resumeCheckpoint,
    discardCheckpoint,
  };
};

export type BatchRunController = ReturnType<typeof useBatchRun>;
