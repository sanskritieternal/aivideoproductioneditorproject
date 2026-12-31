// A batch that runs in a background run window, shown on its page like any other batch (plan 109).
import type { BatchPlanMode, BatchRun, BatchSnapshot, BatchStatus } from './batchRun.ts';

type Job = { jobId: string; itemId: string; status: string; error?: string | null };
export type RunState = { runId: string; status: string; waitingReason?: string | null; createdAt: number; jobs: Job[] };

export type RunsApi = {
  start: (payload: unknown) => Promise<RunState>;
  control: (payload: { action: string; runId: string; options?: unknown }) => Promise<unknown>;
  onChanged: (handler: (run: RunState) => void) => () => void;
};

const STATUS: Record<string, BatchStatus> = { queued: 'running', running: 'running', pausing: 'pausing', paused: 'paused', 'needs-you': 'paused', interrupted: 'paused', cancelling: 'stopping', cancelled: 'stopped', finished: 'finished' };

export const snapshotOfRun = (run: RunState, mode: BatchPlanMode): BatchSnapshot => {
  const of = (...states: string[]) => run.jobs.filter((job) => states.includes(job.status));
  const ids = (jobs: Job[]) => jobs.map((job) => job.itemId);
  return {
    status: STATUS[run.status] || 'running',
    mode,
    total: run.jobs.length,
    pending: ids(of('waiting', 'blocked', 'ready')),
    active: ids(of('submitting', 'submitted', 'downloading')),
    completed: ids(of('produced', 'applied', 'review')),
    failed: of('failed', 'unknown').map((job) => ({ id: job.itemId, error: job.status === 'unknown' ? 'It was sent, but the outcome is not known.' : job.error || undefined })),
    stopped: ids(of('cancelled')),
    held: [],
    startedAt: run.createdAt,
    etaMs: null,
    pauseReason: run.status === 'needs-you' ? run.waitingReason || 'It needs you.' : undefined,
  };
};

export const createRemoteBatchRun = (api: RunsApi, request: unknown, mode: BatchPlanMode, onChange: (snapshot: BatchSnapshot) => void, onRefused: (message: string) => void): BatchRun => {
  let run: RunState | null = null;
  let snapshot: BatchSnapshot = { status: 'running', mode, total: 0, pending: [], active: [], completed: [], failed: [], stopped: [], held: [], startedAt: Date.now(), etaMs: null };
  const act = (action: string, options?: unknown) => { if (run) void api.control({ action, runId: run.runId, options }); };
  return {
    start: () => new Promise<BatchSnapshot>((resolve) => {
      let unsubscribe = () => {};
      const take = (next: RunState) => {
        if (run && next.runId !== run.runId) return;
        run = next;
        snapshot = snapshotOfRun(next, mode);
        onChange(snapshot);
        if (next.status === 'finished' || next.status === 'cancelled') { unsubscribe(); resolve(snapshot); }
      };
      void api.start(request).then((started) => {
        unsubscribe = api.onChanged(take);
        take(started);
      }).catch((error) => {
        onRefused(error instanceof Error ? error.message : String(error));
        snapshot = { ...snapshot, status: 'stopped' };
        onChange(snapshot);
        resolve(snapshot);
      });
    }),
    pause: () => act('pause'),
    resume: () => { act('resume'); },
    stop: () => act('cancel'),
    stopItem: (id: string) => {
      const job = run?.jobs.find((entry) => entry.itemId === id && ['waiting', 'blocked', 'ready', 'submitting', 'submitted', 'downloading'].includes(entry.status));
      if (job) act('cancelJob', job.jobId);
      return Boolean(job);
    },
    holdItem: () => false,
    releaseItem: () => false,
    snapshot: () => snapshot,
  } as unknown as BatchRun;
};
