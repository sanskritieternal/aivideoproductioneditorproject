/**
 * Task Center — a tiny in-memory registry of long-running work (generations,
 * uploads, analyses) so the toolbar can show progress for everything at once.
 *
 * Services call `startTask()` and update the handle as they poll; UI code
 * subscribes with `subscribeTasks()` / `useTaskCenter()`.
 */

import { getSoleRunKey } from './shotRunKey.ts';
import { recordError } from './errorLog.ts';

export type TaskKind = 'image' | 'video' | 'audio' | '3d' | 'analysis' | 'upload' | 'export' | 'agent' | 'other';
export type TaskStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled' | 'interrupted';

export type TaskRecord = {
  id: string;
  label: string;
  kind: TaskKind;
  provider?: string;
  /** Stable provider model/route submitted for this job. */
  modelId?: string;
  /** Stable producer identity. Starting the same active key returns the existing task. */
  key?: string;
  parentId?: string;
  projectId?: string;
  workspaceId?: string;
  originLabel?: string;
  status: TaskStatus;
  /** 0-1, or null when indeterminate. */
  progress: number | null;
  message?: string;
  startedAt: number;
  updatedAt: number;
  finishedAt?: number;
  /** Rough expected duration in ms, used to animate indeterminate jobs. */
  estimatedMs?: number;
  error?: string;
  cancel?: () => void;
  cancelLabel?: string;
  cancelMessage?: string;
  /** The shot run ("video:3") this job belongs to, set only when it was the single open run (see shotRunKey.ts). */
  runKey?: string;
  retry?: () => unknown | Promise<unknown>;
  open?: () => void;
};

export type TaskHandle = {
  id: string;
  update: (patch: Partial<Pick<TaskRecord, 'progress' | 'message' | 'label' | 'estimatedMs' | 'status'>>) => void;
  complete: (message?: string) => void;
  fail: (error: unknown) => void;
  cancel: () => void;
};

type Listener = (tasks: TaskRecord[]) => void;

const tasks = new Map<string, TaskRecord>();
const listeners = new Set<Listener>();
const DONE_TTL_MS = 10 * 60_000;
const MAX_HISTORY = 50;
const STORAGE_KEY = 'studio_task_center_v2';

type TaskContext = Pick<TaskRecord, 'projectId' | 'workspaceId' | 'originLabel'>;
let currentContext: TaskContext = {};

/** Sets the visible app context copied into subsequently created background jobs. */
export const setTaskCenterContext = (context: TaskContext) => {
  currentContext = { ...context };
};

let counter = 0;
const nextId = () => `task-${Date.now().toString(36)}-${(counter += 1).toString(36)}`;

const persist = () => {
  if (typeof window === 'undefined') return;
  try {
    const serializable = snapshot().map(({ cancel: _cancel, retry: _retry, open: _open, ...task }) => task);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch {
    // Task visibility must never break the job that is being tracked.
  }
};

const restore = () => {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const saved = raw ? JSON.parse(raw) as TaskRecord[] : [];
    const now = Date.now();
    saved.slice(0, MAX_HISTORY).forEach((record) => {
      if (!record?.id || !record.label) return;
      const wasActive = record.status === 'running' || record.status === 'queued';
      // A batch's failures are listed on its page while it is open; a failed batch from an earlier session is not shown as a new failure.
      if (record.key?.includes(':batch:') && (record.status === 'failed' || wasActive)) return;
      const restored: TaskRecord = {
        ...record,
        status: wasActive ? 'interrupted' : record.status,
        message: wasActive ? 'Interrupted when the app closed. Return to the source page to retry safely.' : record.message,
        error: wasActive ? 'Interrupted before completion.' : record.error,
        updatedAt: wasActive ? now : record.updatedAt,
        finishedAt: wasActive ? now : record.finishedAt,
      };
      if (!restored.finishedAt || now - restored.finishedAt <= DONE_TTL_MS) tasks.set(restored.id, restored);
    });
  } catch {
    // Ignore invalid data from older development builds.
  }
};

const snapshot = () => Array.from(tasks.values()).sort((a, b) => {
  const rank = (task: TaskRecord) => (task.status === 'running' || task.status === 'queued' ? 0 : 1);
  return rank(a) - rank(b) || b.updatedAt - a.updatedAt;
});

const emit = () => {
  persist();
  const list = snapshot();
  listeners.forEach((listener) => {
    try {
      listener(list);
    } catch (error) {
      console.error('Task listener failed', error);
    }
  });
};

const prune = () => {
  const now = Date.now();
  const finished = snapshot().filter((task) => task.status !== 'running' && task.status !== 'queued');
  finished.forEach((task, index) => {
    if (index >= MAX_HISTORY || (task.finishedAt && now - task.finishedAt > DONE_TTL_MS)) {
      tasks.delete(task.id);
    }
  });
};

const patchTask = (id: string, patch: Partial<TaskRecord>) => {
  const current = tasks.get(id);
  if (!current) return;
  if (current.status !== 'running' && current.status !== 'queued') return;
  tasks.set(id, { ...current, ...patch, updatedAt: Date.now() });
  // A batch records each failed item itself (useBatchRun); its own record only sums them up.
  if (patch.status === 'failed' && !current.key?.includes(':batch')) {
    recordError({ source: current.originLabel || current.label, reason: patch.error, project: current.projectId, model: current.modelId || current.provider });
  }
  emit();
};

export const startTask = (input: {
  label: string;
  kind?: TaskKind;
  provider?: string;
  modelId?: string;
  key?: string;
  parentId?: string;
  projectId?: string;
  workspaceId?: string;
  originLabel?: string;
  message?: string;
  estimatedMs?: number;
  progress?: number | null;
  cancel?: () => void;
  cancelLabel?: string;
  cancelMessage?: string;
  retry?: () => unknown | Promise<unknown>;
  open?: () => void;
}): TaskHandle => {
  if (input.key) {
    const existing = snapshot().find((task) => task.key === input.key && (task.status === 'running' || task.status === 'queued'));
    if (existing) return createHandle(existing.id);
  }
  const id = nextId();
  const now = Date.now();
  tasks.set(id, {
    id,
    label: input.label,
    kind: input.kind || 'other',
    provider: input.provider,
    modelId: input.modelId,
    key: input.key,
    parentId: input.parentId,
    projectId: input.projectId ?? currentContext.projectId,
    workspaceId: input.workspaceId ?? currentContext.workspaceId,
    originLabel: input.originLabel ?? currentContext.originLabel,
    status: 'running',
    progress: input.progress ?? null,
    message: input.message,
    startedAt: now,
    updatedAt: now,
    estimatedMs: input.estimatedMs,
    cancel: input.cancel,
    cancelLabel: input.cancelLabel,
    cancelMessage: input.cancelMessage,
    runKey: getSoleRunKey() ?? undefined,
    retry: input.retry,
    open: input.open,
  });
  prune();
  emit();
  return createHandle(id);
};

const createHandle = (id: string): TaskHandle => ({
    id,
    update: (patch) => patchTask(id, patch),
    complete: (message) => patchTask(id, { status: 'done', progress: 1, message: message || 'Done', finishedAt: Date.now() }),
    fail: (error) => patchTask(id, {
      status: 'failed',
      error: error instanceof Error ? error.message : String(error || 'Failed'),
      message: error instanceof Error ? error.message : String(error || 'Failed'),
      finishedAt: Date.now(),
    }),
    cancel: () => cancelTask(id),
  });

export const cancelTask = (id: string) => {
  const current = tasks.get(id);
  if (!current || (current.status !== 'running' && current.status !== 'queued')) return;
  current.cancel?.();
  patchTask(id, { status: 'cancelled', message: current.cancelMessage || 'Cancelled', finishedAt: Date.now() });
};

/** Cancels the running jobs that were started by one shot run ("video:3"), so its provider jobs are told to stop (plan 99). */
export const cancelTasksForRun = (runKey: string) => {
  [...tasks.values()]
    .filter((task) => task.runKey === runKey && (task.status === 'running' || task.status === 'queued'))
    .forEach((task) => cancelTask(task.id));
};

/** Wraps a promise-returning job so success/failure is recorded automatically. */
export const trackTask = async <T>(
  input: Parameters<typeof startTask>[0],
  job: (task: TaskHandle) => Promise<T>,
): Promise<T> => {
  const task = startTask(input);
  try {
    const result = await job(task);
    task.complete();
    return result;
  } catch (error) {
    task.fail(error);
    throw error;
  }
};

export const subscribeTasks = (listener: Listener) => {
  listeners.add(listener);
  listener(snapshot());
  return () => {
    listeners.delete(listener);
  };
};

export const getTasks = () => snapshot();

export const dismissTask = (id: string) => {
  const task = tasks.get(id);
  if (!task || task.status === 'running' || task.status === 'queued') return;
  tasks.delete(id);
  emit();
};

/**
 * Removes the failed records a page's batch leaves behind when it runs again, so the toolbar counts only its last run:
 * the batch's own record (its key) and the single provider calls of the same kind made from a project page (they have no key).
 * Another page's batch record is kept.
 */
export const dismissFailedTasksForBatch = (match: { key: string; kind: TaskKind }) => {
  let changed = false;
  snapshot().forEach((task) => {
    if (task.status !== 'failed' && task.status !== 'interrupted') return;
    const ours = task.key ? task.key === match.key : task.kind === match.kind && String(task.workspaceId || '').startsWith('project');
    if (ours) { tasks.delete(task.id); changed = true; }
  });
  if (changed) emit();
};

/**
 * Removes the failed single provider calls of one kind that finished in the last moments, for a batch that is about to try the item again:
 * a refused try ("too many at once") is not a failure while it is repeated. Records with a key (a batch's own) and older ones stay.
 */
export const dismissFailedCallsSince = (match: { kind: TaskKind; since: number }) => {
  let changed = false;
  snapshot().forEach((task) => {
    if (task.status !== 'failed' || task.key || task.kind !== match.kind) return;
    if (!String(task.workspaceId || '').startsWith('project')) return;
    if ((task.finishedAt ?? 0) < match.since) return;
    tasks.delete(task.id);
    changed = true;
  });
  if (changed) emit();
};

export const clearFinishedTasks = () => {
  snapshot().forEach((task) => {
    if (task.status !== 'running' && task.status !== 'queued') tasks.delete(task.id);
  });
  emit();
};

/** Estimated progress for indeterminate jobs: eases toward 90% over the expected duration. */
export const estimateProgress = (task: TaskRecord, now = Date.now()) => {
  if (task.status === 'done') return 1;
  if (typeof task.progress === 'number') return Math.min(1, Math.max(0, task.progress));
  const expected = task.estimatedMs || 60_000;
  const elapsed = now - task.startedAt;
  return Math.min(0.92, 1 - Math.exp(-elapsed / expected));
};

export const summarizeTasks = (list: TaskRecord[]) => {
  const active = list.filter((task) => task.status === 'running' || task.status === 'queued');
  // A failed batch record already stands for the single provider calls it made from the same project page, so they are not counted again (APP-872).
  const failedBatches = list.filter((task) => task.status === 'failed' && task.key?.includes(':batch:'));
  const coveredByBatch = (task: TaskRecord) => !task.key && failedBatches.some((batch) => batch.kind === task.kind
    && String(task.workspaceId || '').startsWith('project') && (!batch.projectId || !task.projectId || batch.projectId === task.projectId));
  // A failure of one shot's run ("video:26") is over once the same run finished later: the clip is there, so it is not counted any more (APP-1145).
  const supersededByLaterSuccess = (task: TaskRecord) => !!task.runKey && list.some((other) => other.status === 'done' && other.runKey === task.runKey
    && (other.finishedAt ?? other.updatedAt) > (task.finishedAt ?? task.updatedAt));
  const failed = list.filter((task) => task.status === 'failed' && !coveredByBatch(task) && !supersededByLaterSuccess(task));
  return { active, failed, activeCount: active.length, failedCount: failed.length };
};

restore();
