/**
 * Paid jobs that can be fetched again (audit WP-32): a status check that survives passing trouble, and the Fetch of a job the app
 * stopped waiting for. The job ids live in providerJobLedger.
 */
import { forgetJob, isWatchedJob, listPendingJobs, rememberJob, watchJob, type LedgerStore, type PendingJob } from './providerJobLedger.ts';

const TEMPORARY = [408, 425, 429, 500, 502, 503, 504];
const isCancel = (error: unknown) => {
  const e = error as { name?: string; message?: string } | null;
  return Boolean(e && (e.name === 'AbortError' || e.name === 'ShotStoppedError' || /^cancell?ed\.?$/i.test(String(e.message || ''))));
};

/**
 * Repeats a status check (never a submit) after a dropped connection or a busy answer. `status` reads the HTTP status of a
 * reply; the last reply or error is handed back when the trouble does not pass.
 */
export const retryCheck = async <T>(
  check: () => Promise<T>,
  opts: { status?: (reply: T) => number; attempts?: number; sleep?: (ms: number) => Promise<unknown> } = {},
): Promise<T> => {
  const attempts = opts.attempts ?? 6;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); }));
  const statusOf = opts.status ?? ((reply: T) => Number((reply as { status?: unknown } | null)?.status) || 0);
  for (let attempt = 1; ; attempt += 1) {
    try {
      const reply = await check();
      if (attempt >= attempts || !TEMPORARY.includes(statusOf(reply))) return reply;
    } catch (error) {
      const status = Number((error as { status?: unknown } | null)?.status) || 0;
      if (attempt >= attempts || isCancel(error) || (status && !TEMPORARY.includes(status))) throw error;
    }
    await sleep(Math.min(1000 * 2 ** (attempt - 1), 15000));
  }
};

export type JobRecord = { provider: string; id: string; model: string; label?: string; media: NonNullable<PendingJob['media']>; statusUrl?: string; responseUrl?: string };

/** Keeps a submitted job until its result is in hand. `done()` drops it; `stop()` only ends the waiting, so it shows in the list. */
export const keepJob = (job: JobRecord, store?: LedgerStore | null) => {
  const key = `${job.provider}:${job.id}`;
  rememberJob({ key, provider: job.provider, model: job.model, requestId: job.id, statusUrl: job.statusUrl, responseUrl: job.responseUrl, label: job.label?.slice(0, 80), media: job.media }, store);
  const release = watchJob(key);
  return { done: () => { release(); forgetJob(key, store); }, stop: release };
};

export const listUnfinishedJobs = (store?: LedgerStore | null): PendingJob[] => listPendingJobs(store).filter((job) => !isWatchedJob(job.key));

export type FetchedJob =
  | { state: 'running' }
  | { state: 'failed'; message: string }
  | { state: 'done'; url: string; headers?: Record<string, string> };

const DONE = /^(success|succeeded|completed|complete|finished|done)$/i;
const FAILED = /^(failed|failure|error|cancell?ed|canceled|aborted|nsfw)$/i;
const MEDIA = { video: /\.(mp4|webm|mov|mkv)(\?|$)/i, audio: /\.(mp3|wav|m4a|ogg|flac|aac)(\?|$)/i, image: /\.(png|jpe?g|webp)(\?|$)/i, world: /./ };

/** Every address in a provider's answer, whatever it calls the field. */
const addresses = (value: unknown, found: string[] = []): string[] => {
  if (typeof value === 'string') { if (/^(https?:\/\/|data:(video|audio|image)\/|\/)/i.test(value)) found.push(value); }
  else if (value && typeof value === 'object') Object.entries(value).forEach(([key, entry]) => { if (!/^(input|request|status_url|cancel_url|response_url|urls|logs)$/i.test(key)) addresses(entry, found); });
  return found;
};

export const readJobAnswer = (job: PendingJob, answer: unknown): FetchedJob | { state: 'result-elsewhere' } => {
  const data = (answer || {}) as Record<string, any>;
  const state = String(data.status || data.state || data.data?.status || '');
  if (FAILED.test(state) || data.error && data.done) return { state: 'failed', message: String(data.error?.message || data.error || data.error_msg || data.error_message || state) };
  if (!(DONE.test(state) || data.done === true)) return { state: 'running' };
  if (job.responseUrl) return { state: 'result-elsewhere' };
  const all = addresses(data.output ?? data.task_output ?? data.results ?? data.content ?? data.song_paths ?? data.audio ?? data);
  const url = all.find((entry) => MEDIA[job.media || 'video'].test(entry)) || all.find((entry) => !entry.startsWith('/')) || all[0];
  if (!url) return { state: 'failed', message: 'The job is finished but its answer holds no file.' };
  return { state: 'done', url: url.startsWith('/') && job.statusUrl ? new URL(url, job.statusUrl).href : url };
};

/** Asks the provider about a kept job. `authFor` gives the key header, sent only to the address the job was made at. */
export const checkKeptJob = async (
  job: PendingJob,
  authFor: (job: PendingJob) => Record<string, string>,
  fetchImpl: typeof fetch = fetch,
  store?: LedgerStore | null,
): Promise<FetchedJob> => {
  if (!job.statusUrl) return { state: 'failed', message: 'The app has no status address for this job. Look for it in your provider account.' };
  const headers = authFor(job);
  const read = async (url: string) => {
    const response = await retryCheck(() => fetchImpl(url, { headers }));
    if (response.status === 404 || response.status === 410) { forgetJob(job.key, store); throw new Error('The provider no longer has this job. It was removed from the list.'); }
    if (!response.ok) throw new Error(`The provider answered ${response.status}. The job stays in the list.`);
    return response.json();
  };
  let result = readJobAnswer(job, await read(job.statusUrl));
  if (result.state === 'result-elsewhere') result = readJobAnswer({ ...job, responseUrl: undefined }, { done: true, output: await read(job.responseUrl!) });
  if (result.state === 'failed') forgetJob(job.key, store);
  if (result.state !== 'done') return result as FetchedJob;
  const sameOrigin = result.url.startsWith('http') && new URL(result.url).origin === new URL(job.statusUrl).origin;
  return { ...result, ...(sameOrigin ? { headers } : {}) };
};
