/**
 * Persistent Job Queue Adapter (PKG-21).
 *
 * Wraps `createJobQueue` with automatic serialization to `localStorage` (or any
 * custom `KeyValueStorage` such as IndexedDB / project file storage). On restart
 * hydration, previously `running` jobs become `interrupted` and are exposed via
 * `getInterruptedJobs()` so the UI can ask before retrying paid calls.
 */

import { createJobQueue, type EnqueueInput, type JobQueue, type JobQueueOptions, type JobRecord, type JobStatus } from './jobQueue.ts';

export type KeyValueStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export const JOB_QUEUE_STORAGE_KEY = 'studio_job_queue_v1';

export type PersistentJobQueue<TMeta = Record<string, unknown>> = JobQueue<TMeta> & {
  restoredCount: number;
  interruptedCount: number;
  getInterruptedJobs(): JobRecord<TMeta>[];
  flush(): void;
};

const defaultStorage = (): KeyValueStorage | null => {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
};

export function createPersistentJobQueue<TMeta = Record<string, unknown>>(
  options: JobQueueOptions & { storage?: KeyValueStorage | null; storageKey?: string } = {},
): PersistentJobQueue<TMeta> {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const key = options.storageKey ?? JOB_QUEUE_STORAGE_KEY;
  const queue = createJobQueue<TMeta>(options);

  let restoredCount = 0;
  let interruptedCount = 0;

  if (storage) {
    try {
      const raw = storage.getItem(key);
      if (raw) {
        const res = queue.hydrate(raw);
        restoredCount = res.restored;
        interruptedCount = res.interrupted;
      }
    } catch {
      // Corrupt or blocked storage starts cleanly without crashing the app.
    }
  }

  const flush = () => {
    if (!storage) return;
    try {
      storage.setItem(key, queue.serialize());
    } catch {
      // Full/blocked storage must never break an active generation run.
    }
  };

  return {
    get restoredCount() { return restoredCount; },
    get interruptedCount() { return interruptedCount; },
    getInterruptedJobs: () => queue.list('interrupted'),
    flush,
    enqueue(input: EnqueueInput<TMeta>) {
      const res = queue.enqueue(input);
      if (!res.duplicate) flush();
      return res;
    },
    claimNext(providers?: string[]) {
      const job = queue.claimNext(providers);
      if (job) flush();
      return job;
    },
    complete(id: string) {
      const job = queue.complete(id);
      if (job) flush();
      return job;
    },
    fail(id: string, error: string) {
      const job = queue.fail(id, error);
      if (job) flush();
      return job;
    },
    cancel(id: string) {
      const job = queue.cancel(id);
      if (job) flush();
      return job;
    },
    retry(id: string) {
      const job = queue.retry(id);
      if (job) flush();
      return job;
    },
    get: (id: string) => queue.get(id),
    list: (status?: JobStatus) => queue.list(status),
    runningCount: (provider?: string) => queue.runningCount(provider),
    serialize: () => queue.serialize(),
    hydrate(raw: string) {
      const res = queue.hydrate(raw);
      restoredCount = res.restored;
      interruptedCount = res.interrupted;
      flush();
      return res;
    },
  };
}
