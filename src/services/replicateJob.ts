/**
 * One Replicate job from start to finish (FIX-01, FIX-02): what may be sent again, how long to wait, and how a job that was left running is
 * picked up later. Every prediction is billed when it is made, so a second request goes out only when the first one certainly made no job.
 */
import { isProviderCancel } from './providerAbort.ts';
import { findPendingJob, forgetJob, rememberJob, requestKey, unfinishedJob, watchJob } from './providerJobLedger.ts';

/** An answer from Replicate (or the team proxy in front of it) with its HTTP status. */
export class ReplicateHttpError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ReplicateHttpError';
    this.status = status;
  }
}

/** Set only on errors of the request that makes a job: a 404 while checking a job says nothing about the input. */
const refusedBeforeStart = new WeakSet<object>();
const statusOf = (error: unknown) => Number((error as { status?: unknown } | null)?.status) || 0;
const wasRefused = (error: unknown) => typeof error === 'object' && error !== null && refusedBeforeStart.has(error);

/** The model refused the input (400 or 422), so no job was made and another input shape may be tried. */
export const isInputRejected = (error: unknown): boolean => wasRefused(error) && [400, 422].includes(statusOf(error));

/** In a catch block before the next input shape: gives the error back when the input was refused, and throws it again in every other case. */
export const nextShapeOnly = (error: unknown): unknown => {
  if (!isInputRejected(error)) throw error;
  return error;
};

/** The same before another model: also allowed when this model does not exist on Replicate (404). */
export const nextModelOnly = (error: unknown): unknown => {
  if (!isInputRejected(error) && !(wasRefused(error) && statusOf(error) === 404)) throw error;
  return error;
};

export type ReplicatePrediction = { id?: string; status?: string; output?: any; error?: unknown; urls?: { get?: string; cancel?: string } };

export type ReplicateTransport = {
  create: () => Promise<ReplicatePrediction>;
  check: (url: string) => Promise<ReplicatePrediction>;
};

const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
/** Busy or limited: Replicate made no job. A 500, 502 or 504 is not here, because the job may exist. */
const NO_JOB_MADE = [429, 503];
const PASSING_TROUBLE = [429, 500, 502, 503, 504];
const MAX_CREATE_RETRIES = 3;
const MAX_LOST_CHECKS = 20;

/** Jobs this window is waiting for now: an identical request made meanwhile is a second job on purpose (a batch of variations). */
const watched = new Set<string>();

const createJob = async (transport: ReplicateTransport, isCancelled?: () => boolean): Promise<ReplicatePrediction> => {
  for (let attempt = 0; ; attempt += 1) {
    if (isCancelled?.()) throw new Error('Cancelled.');
    try {
      return await transport.create();
    } catch (error) {
      if (isProviderCancel(error)) throw error;
      if (!NO_JOB_MADE.includes(statusOf(error)) || attempt >= MAX_CREATE_RETRIES) {
        if (typeof error === 'object' && error !== null) refusedBeforeStart.add(error);
        throw error;
      }
      await wait(Math.min(1000 * 2 ** attempt, 8000) + Math.random() * 500);
    }
  }
};

type Finished = { output: any } | { gone: true; error: Error };

const waitForJob = async (url: string, transport: ReplicateTransport, maxChecks: number, isCancelled?: () => boolean): Promise<Finished | null> => {
  let lost = 0;
  for (let checks = 0; checks < maxChecks; checks += 1) {
    if (isCancelled?.()) throw new Error('Cancelled.');
    let prediction: ReplicatePrediction | null = null;
    try {
      prediction = await transport.check(url);
      lost = 0;
    } catch (error) {
      if (isProviderCancel(error)) throw error;
      const status = statusOf(error);
      if (status === 404 || status === 410) return { gone: true, error: error as Error };
      // The job goes on at Replicate while the connection is down, so a few lost checks do not end the wait.
      lost += 1;
      if ((status && !PASSING_TROUBLE.includes(status)) || lost > MAX_LOST_CHECKS) throw error;
    }
    if (prediction?.status === 'succeeded') return { output: prediction.output };
    if (prediction?.status === 'failed' || prediction?.status === 'canceled' || prediction?.status === 'aborted') {
      return { gone: true, error: new Error(`Replicate Prediction Failed: ${prediction.error || prediction.status}`) };
    }
    await wait(prediction ? 1000 : 2000);
  }
  return null;
};

export const runReplicateJob = async (options: {
  model: string;
  input: unknown;
  transport: ReplicateTransport;
  maxChecks: number;
  isCancelled?: () => boolean;
  onJob?: (job: { id: string; cancelUrl: string }) => void;
}): Promise<any> => {
  const { model, input, transport, maxChecks, isCancelled, onJob } = options;
  const key = requestKey('replicate', model, input);
  const forget = (id: string) => { if (findPendingJob(key)?.requestId === id) forgetJob(key); };
  const cancelUrlOf = (id: string, given?: string) => given || `https://api.replicate.com/v1/predictions/${id}/cancel`;

  const follow = async (id: string, url: string): Promise<Finished> => {
    watched.add(id);
    const release = watchJob(key);
    try {
      const finished = await waitForJob(url, transport, maxChecks, isCancelled);
      if (!finished) throw unfinishedJob('Replicate', id, 'It was not sent again. Try the same request again later to pick up its result.', key);
      forget(id);
      return finished;
    } catch (error) {
      if (isCancelled?.()) forget(id);
      throw error;
    } finally {
      watched.delete(id);
      release();
    }
  };

  const earlier = findPendingJob(key);
  if (earlier?.statusUrl && !watched.has(earlier.requestId)) {
    onJob?.({ id: earlier.requestId, cancelUrl: cancelUrlOf(earlier.requestId, earlier.cancelUrl) });
    const finished = await follow(earlier.requestId, earlier.statusUrl);
    if ('output' in finished) return finished.output;
    // It ended without a result before this request was made: this request is a new one.
  }

  const created = await createJob(transport, isCancelled);
  const url = created?.urls?.get;
  if (!url) throw new Error('Replicate did not return a polling URL.');
  const id = created.id || url.split('?')[0].split('/').pop() || url;
  rememberJob({ key, provider: 'replicate', model, requestId: id, statusUrl: url, cancelUrl: created.urls?.cancel });
  onJob?.({ id, cancelUrl: cancelUrlOf(id, created.urls?.cancel) });
  const finished = await follow(id, url);
  if ('output' in finished) return finished.output;
  throw finished.error;
};

/** How many pictures a request carries, whatever the model calls the field. */
const PICTURE_FIELDS = ['image', 'image_input', 'image_urls', 'input_image', 'input_images', 'reference_images', 'images', 'start_image', 'first_frame_image', 'end_image', 'last_frame'];
const pictureCount = (payload: Record<string, unknown>): number =>
  PICTURE_FIELDS.reduce((sum, key) => sum + (Array.isArray(payload[key]) ? (payload[key] as unknown[]).length : payload[key] ? 1 : 0), 0);

/** The things a person chose, each under any of the names a model takes it by. */
const CHOICES: Array<(payload: Record<string, unknown>) => boolean> = [
  (p) => Boolean(p.aspect_ratio || p.aspectRatio || p.ratio || p.size || (p.width && p.height)),
  (p) => Boolean(p.duration || p.duration_seconds || p.seconds),
  (p) => Boolean(p.resolution || p.image_size || p.size),
  (p) => p.generate_audio === false,
  (p) => Boolean(p.lora || p.lora_weights || p.lora_url),
];

/** Whether `next` still asks for all that `full` asks for: the same pictures, shape, length, size and sound (audit F-0395). */
export const keepsRequest = (full: Record<string, unknown>, next: Record<string, unknown>): boolean =>
  pictureCount(next) >= pictureCount(full) && CHOICES.every((has) => !has(full) || has(next));

/** The shapes worth trying: those that send everything the first one does. A reduced request is never sent by itself. */
export const keepingRequest = <T extends Record<string, unknown>>(payloads: T[]): T[] => payloads.filter((payload) => keepsRequest(payloads[0], payload));

/** The next shape after a refusal, or the provider's refusal itself when that shape would leave something out. */
export const sameRequest = <T extends Record<string, unknown>>(error: unknown, full: Record<string, unknown>, next: T): T => {
  nextShapeOnly(error);
  if (!keepsRequest(full, next)) throw error;
  return next;
};
