/**
 * Durable Studio Job Queue (PKG-21).
 *
 * Pure TypeScript queue state machine designed to persist across restarts
 * without double-billing:
 * - Idempotency key deduplication (prevents duplicate queued/running/completed runs)
 * - Per-provider concurrency caps (so one provider never exceeds rate limits)
 * - Restart recovery (`hydrate` marks previously `running` jobs as `interrupted`
 *   for explicit user/agent inspection instead of blindly re-running paid calls)
 */

export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | 'interrupted';

export type JobRecord<TMeta = Record<string, unknown>> = {
  id: string;
  idempotencyKey: string;
  provider: string;
  kind: 'image' | 'video' | 'audio' | 'world' | 'export' | 'analysis';
  status: JobStatus;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  startedAt?: number;
  finishedAt?: number;
  error?: string;
  meta?: TMeta;
};

export type JobQueueOptions = {
  defaultConcurrency?: number;
  providerConcurrency?: Record<string, number>;
  now?: () => number;
};

export type EnqueueInput<TMeta = Record<string, unknown>> = {
  id: string;
  idempotencyKey: string;
  provider: string;
  kind: JobRecord['kind'];
  meta?: TMeta;
};

export type JobQueue<TMeta = Record<string, unknown>> = {
  enqueue(input: EnqueueInput<TMeta>): { job: JobRecord<TMeta>; duplicate: boolean };
  claimNext(providers?: string[]): JobRecord<TMeta> | null;
  complete(id: string): JobRecord<TMeta> | null;
  fail(id: string, error: string): JobRecord<TMeta> | null;
  cancel(id: string): JobRecord<TMeta> | null;
  retry(id: string): JobRecord<TMeta> | null;
  get(id: string): JobRecord<TMeta> | undefined;
  list(status?: JobStatus): JobRecord<TMeta>[];
  runningCount(provider?: string): number;
  serialize(): string;
  hydrate(raw: string): { restored: number; interrupted: number };
};

export function createJobQueue<TMeta = Record<string, unknown>>(options: JobQueueOptions = {}): JobQueue<TMeta> {
  const defaultCap = Math.max(1, options.defaultConcurrency ?? 2);
  const providerCaps = options.providerConcurrency ?? {};
  const now = options.now ?? (() => Date.now());

  const jobs = new Map<string, JobRecord<TMeta>>();
  const byKey = new Map<string, string>();

  const capFor = (provider: string) => Math.max(1, providerCaps[provider] ?? defaultCap);

  const runningCount = (provider?: string): number => {
    let count = 0;
    for (const job of jobs.values()) {
      if (job.status === 'running' && (!provider || job.provider === provider)) count += 1;
    }
    return count;
  };

  return {
    enqueue(input) {
      const existingId = byKey.get(input.idempotencyKey);
      if (existingId) {
        const existing = jobs.get(existingId);
        if (existing && existing.status !== 'cancelled' && existing.status !== 'failed') {
          return { job: { ...existing }, duplicate: true };
        }
      }
      const ts = now();
      const job: JobRecord<TMeta> = {
        id: input.id,
        idempotencyKey: input.idempotencyKey,
        provider: input.provider,
        kind: input.kind,
        status: 'queued',
        attempts: 0,
        createdAt: ts,
        updatedAt: ts,
        ...(input.meta !== undefined ? { meta: input.meta } : {}),
      };
      jobs.set(job.id, job);
      byKey.set(job.idempotencyKey, job.id);
      return { job: { ...job }, duplicate: false };
    },

    claimNext(providers) {
      const allowed = providers ? new Set(providers) : null;
      const queued = [...jobs.values()]
        .filter((j) => j.status === 'queued' && (!allowed || allowed.has(j.provider)))
        .sort((a, b) => a.createdAt - b.createdAt);

      for (const job of queued) {
        if (runningCount(job.provider) < capFor(job.provider)) {
          const ts = now();
          job.status = 'running';
          job.attempts += 1;
          job.startedAt = ts;
          job.updatedAt = ts;
          return { ...job };
        }
      }
      return null;
    },

    complete(id) {
      const job = jobs.get(id);
      if (!job || job.status !== 'running') return null;
      const ts = now();
      job.status = 'completed';
      job.finishedAt = ts;
      job.updatedAt = ts;
      delete job.error;
      return { ...job };
    },

    fail(id, error) {
      const job = jobs.get(id);
      if (!job || (job.status !== 'running' && job.status !== 'queued')) return null;
      const ts = now();
      job.status = 'failed';
      job.error = error;
      job.finishedAt = ts;
      job.updatedAt = ts;
      return { ...job };
    },

    cancel(id) {
      const job = jobs.get(id);
      if (!job || (job.status !== 'queued' && job.status !== 'running' && job.status !== 'interrupted')) return null;
      const ts = now();
      job.status = 'cancelled';
      job.finishedAt = ts;
      job.updatedAt = ts;
      return { ...job };
    },

    retry(id) {
      const job = jobs.get(id);
      if (!job || (job.status !== 'failed' && job.status !== 'interrupted' && job.status !== 'cancelled')) return null;
      const ts = now();
      job.status = 'queued';
      job.updatedAt = ts;
      delete job.error;
      delete job.finishedAt;
      byKey.set(job.idempotencyKey, job.id);
      return { ...job };
    },

    get(id) {
      const job = jobs.get(id);
      return job ? { ...job } : undefined;
    },

    list(status) {
      return [...jobs.values()]
        .filter((j) => !status || j.status === status)
        .sort((a, b) => a.createdAt - b.createdAt)
        .map((j) => ({ ...j }));
    },

    runningCount,

    serialize() {
      return JSON.stringify({ version: 1, jobs: [...jobs.values()] });
    },

    hydrate(raw) {
      jobs.clear();
      byKey.clear();
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { restored: 0, interrupted: 0 };
      }
      const list = (parsed && typeof parsed === 'object' && Array.isArray((parsed as { jobs?: unknown }).jobs))
        ? (parsed as { jobs: JobRecord<TMeta>[] }).jobs
        : [];
      let interrupted = 0;
      const ts = now();
      for (const item of list) {
        if (!item || typeof item.id !== 'string' || typeof item.idempotencyKey !== 'string') continue;
        const copy: JobRecord<TMeta> = { ...item };
        if (copy.status === 'running') {
          copy.status = 'interrupted';
          copy.updatedAt = ts;
          copy.error = copy.error || 'Interrupted by restart — inspect before retrying';
          interrupted += 1;
        }
        jobs.set(copy.id, copy);
        byKey.set(copy.idempotencyKey, copy.id);
      }
      return { restored: jobs.size, interrupted };
    },
  };
}
