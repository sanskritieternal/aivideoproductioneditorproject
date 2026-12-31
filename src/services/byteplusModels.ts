import { keepJob, retryCheck } from './paidJobs.ts';
/**
 * BytePlus ModelArk video (Seedance), APP-711: model list, request builder, answer readers and a
 * task runner that takes its network call as a parameter, so it can be unit-tested with fake answers.
 *
 * NOTHING HERE HAS EVER BEEN RUN AGAINST BYTEPLUS. No key was available and no real call was made.
 *
 * VERIFIED from BytePlus's public docs (read 2026-12-14, pages last updated 2026-12-08):
 *  - Create task: POST https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks, Bearer key; answer { id }.
 *    https://docs.byteplus.com/en/docs/ModelArk/create-video-generation-task-api (also the .md copy under /docs/en/modelark/)
 *    Body fields: model, content[], resolution, ratio (default adaptive), duration, generate_audio (default true),
 *    watermark (default false), seed (default -1, range -1..2147483647). Content roles first_frame and last_frame
 *    (last_frame only together with first_frame). ratio values 16:9 4:3 1:1 3:4 9:16 21:9 adaptive; with a first frame
 *    only adaptive is accepted. duration 4..30 seconds or -1 (automatic). resolution: Seedance 2.5 480p 720p 1080p 4k,
 *    2.5 flash 480p 720p only (default 720p).
 *  - Retrieve task: GET https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks/{id}, same key.
 *    https://docs.byteplus.com/en/docs/ModelArk/get-video-generation-task-api
 *    Answer fields: id, model, status, content.video_url, usage, error (object), created_at, updated_at, duration, ratio, resolution ...
 *    The video address is valid 24 hours (up to 100 downloads) and lives on
 *    ark-content-generation-ap-southeast-1.tos-ap-southeast-1.volces.com (docs example). Task ids are valid 7 days.
 *  - Status words queued, running, succeeded, failed, expired; the docs say to poll until succeeded (their sample waits 10 s):
 *    https://docs.byteplus.com/docs/en/modelark/video-generation-tutorial.md
 *  - Model ids dreamina-seedance-2-5-260628 and dreamina-seedance-2-5-flash-261115:
 *    https://docs.byteplus.com/docs/en/modelark/seedance-2-5.md
 * Everything else is marked UNVERIFIED below (and in BYTEPLUS_UNVERIFIED). Check each against a real
 * answer before the provider is offered on Make Video.
 *
 * No page runs this yet: it is not in the Defaults lists (L-22) and not in aiReadiness.
 */

export const BYTEPLUS_API_KEY_STORAGE_KEY = 'byteplus_api_key';
export const BYTEPLUS_BASE_URL = 'https://ark.ap-southeast.bytepluses.com/api/v3';
export const BYTEPLUS_HOST = 'ark.ap-southeast.bytepluses.com';
/** Where the finished video is downloaded from (host of the docs example answer; the key is never sent there). */
export const BYTEPLUS_VIDEO_HOST = 'ark-content-generation-ap-southeast-1.tos-ap-southeast-1.volces.com';

/** Every fact below that was not confirmed from BytePlus's docs or a real answer. Shown in the tracker too. */
export const BYTEPLUS_UNVERIFIED: readonly string[] = [
  'status word cancelled (the docs list queued, running, succeeded, failed, expired; cancelled is still read as a failure)',
  'price per second or per token (BytePlus publishes a Seedance 2.5 pricing calculator, not a table; no price is shown)',
  'body of an HTTP error when a submit is rejected (docs show only error.code and error.message on a failed task)',
  'Seedream (image) model ids on ModelArk (docs name seedream-5-0 and Dola-Seedream-5.x inconsistently)',
  'whether the result video host is the same for every account and region (only the docs example host is known)',
];

export type ByteplusVideoModelId = 'dreamina-seedance-2-5-260628' | 'dreamina-seedance-2-5-flash-261115';

export type ByteplusVideoSpec = {
  id: ByteplusVideoModelId;
  label: string;
  /** Verified: 4 to 30 seconds (or -1 for automatic). The builder clamps to them. */
  minDuration: number;
  maxDuration: number;
  /** Verified: 16:9 4:3 1:1 3:4 9:16 21:9 and adaptive. */
  aspectRatios: string[];
  /** Verified: flash has no 1080p or 4k. */
  resolutions: string[];
  audio: boolean;
  /** Verified: first_frame plus last_frame. */
  endFrame: boolean;
  /** USD per second. null = not known; the app must not show a price. UNVERIFIED anyway. */
  usdPerSecond: number | null;
};

export const BYTEPLUS_VIDEO_MODELS: Record<ByteplusVideoModelId, ByteplusVideoSpec> = {
  'dreamina-seedance-2-5-260628': {
    id: 'dreamina-seedance-2-5-260628', label: 'Seedance 2.5 (BytePlus)',
    minDuration: 4, maxDuration: 30, aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'adaptive'], resolutions: ['480p', '720p', '1080p', '4k'],
    audio: true, endFrame: true, usdPerSecond: null,
  },
  'dreamina-seedance-2-5-flash-261115': {
    id: 'dreamina-seedance-2-5-flash-261115', label: 'Seedance 2.5 Flash (BytePlus)',
    minDuration: 4, maxDuration: 30, aspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'adaptive'], resolutions: ['480p', '720p'],
    audio: true, endFrame: true, usdPerSecond: null,
  },
};

export const isByteplusVideoModelId = (id: string): id is ByteplusVideoModelId => Object.prototype.hasOwnProperty.call(BYTEPLUS_VIDEO_MODELS, id);

export type ByteplusVideoOptions = {
  duration?: number;
  aspectRatio?: string;
  resolution?: string;
  audio?: boolean;
  seed?: number;
  /** Data URL or https address of the start frame. */
  imageUri?: string;
  /** Data URL or https address of the end frame (only models with endFrame). */
  endImageUri?: string;
};

/** The JSON body of POST /contents/generations/tasks. Only fields listed in this file are sent. */
export const buildByteplusVideoRequest = (model: ByteplusVideoModelId, prompt: string, opts: ByteplusVideoOptions = {}): Record<string, unknown> => {
  const spec = BYTEPLUS_VIDEO_MODELS[model];
  const content: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
  if (opts.imageUri) content.push({ type: 'image_url', image_url: { url: opts.imageUri }, role: 'first_frame' });
  if (opts.imageUri && opts.endImageUri && spec.endFrame) content.push({ type: 'image_url', image_url: { url: opts.endImageUri }, role: 'last_frame' });
  // With a first frame BytePlus keeps the frame's own shape and accepts only adaptive.
  const ratio = opts.imageUri ? 'adaptive' : opts.aspectRatio && spec.aspectRatios.includes(opts.aspectRatio) ? opts.aspectRatio : spec.aspectRatios[0];
  const requested = Number.isFinite(opts.duration) ? Math.round(opts.duration as number) : 5;
  const body: Record<string, unknown> = {
    model,
    content,
    ratio,
    duration: Math.min(spec.maxDuration, Math.max(spec.minDuration, requested)),
    resolution: opts.resolution && spec.resolutions.includes(opts.resolution) ? opts.resolution : '720p',
    watermark: false,
  };
  if (spec.audio) body.generate_audio = opts.audio !== false;
  // Verified range -1..2147483647 (-1 is random).
  if (typeof opts.seed === 'number' && Number.isInteger(opts.seed) && opts.seed >= -1 && opts.seed <= 2147483647) body.seed = opts.seed;
  return body;
};

export const byteplusSubmitUrl = (base = BYTEPLUS_BASE_URL) => `${base.replace(/\/+$/, '')}/contents/generations/tasks`;
/** Verified: GET {base}/contents/generations/tasks/{id} (BytePlus "Retrieve a video generation task"). */
export const byteplusStatusUrl = (taskId: string, base = BYTEPLUS_BASE_URL) => `${byteplusSubmitUrl(base)}/${encodeURIComponent(taskId)}`;

export type ByteplusTaskState =
  | { state: 'pending'; status: string }
  | { state: 'done'; videoUrl: string }
  | { state: 'failed'; message: string };

const asRecord = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? (value as Record<string, unknown>) : {});

/** Reads the id out of the submit answer. Throws when there is none. */
export const readByteplusTaskId = (answer: unknown): string => {
  const id = asRecord(answer).id;
  if (typeof id !== 'string' || !id) throw new Error('BytePlus returned no task id.');
  return id;
};

/** Reads a status answer. A succeeded task with no video address counts as failed, never as done. */
export const readByteplusTask = (answer: unknown): ByteplusTaskState => {
  const data = asRecord(answer);
  const status = String(data.status || '').toLowerCase();
  if (status === 'succeeded') {
    const url = asRecord(data.content).video_url;
    return typeof url === 'string' && url ? { state: 'done', videoUrl: url } : { state: 'failed', message: 'BytePlus finished the task but returned no video address.' };
  }
  // failed and expired are listed by BytePlus; cancelled is not (UNVERIFIED) but is also a dead end.
  if (status === 'failed' || status === 'cancelled' || status === 'canceled' || status === 'expired') {
    const error = asRecord(data.error);
    const message = typeof error.message === 'string' && error.message ? error.message : `BytePlus task ${status}.`;
    return { state: 'failed', message };
  }
  return { state: 'pending', status: status || 'unknown' };
};

export type ByteplusFetch = (url: string, init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

const readJson = async (response: { text: () => Promise<string> }): Promise<unknown> => {
  const text = await response.text().catch(() => '');
  try { return JSON.parse(text); } catch { return { raw: text }; }
};

export type RunByteplusVideoOptions = {
  apiKey: string;
  model: ByteplusVideoModelId;
  prompt: string;
  options?: ByteplusVideoOptions;
  fetchImpl: ByteplusFetch;
  /** Waits between status checks; tests pass a function that returns at once. */
  sleep?: (ms: number) => Promise<void>;
  pollIntervalMs?: number;
  maxPolls?: number;
  baseUrl?: string;
};

/** Submits a task and waits for it. Returns the address of the finished video. Makes calls only through `fetchImpl`. */
export const runByteplusVideo = async (run: RunByteplusVideoOptions): Promise<string> => {
  const key = run.apiKey.trim();
  if (!key) throw new Error('BytePlus API key is missing. Add it in Settings → AI providers.');
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const submit = await run.fetchImpl(byteplusSubmitUrl(run.baseUrl), { method: 'POST', headers, body: JSON.stringify(buildByteplusVideoRequest(run.model, run.prompt, run.options)) });
  const submitted = await readJson(submit);
  if (!submit.ok) throw new Error(`BytePlus submit failed (${submit.status}): ${byteplusErrorText(submitted)}`);
  const taskId = readByteplusTaskId(submitted);
  const sleep = run.sleep || ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const maxPolls = run.maxPolls ?? 120;
  const kept = keepJob({ provider: 'byteplus', id: taskId, model: String(run.model), media: 'video', label: run.prompt, statusUrl: byteplusStatusUrl(taskId, run.baseUrl) });
  try {
  for (let poll = 0; poll < maxPolls; poll += 1) {
    const response = await retryCheck(() => run.fetchImpl(byteplusStatusUrl(taskId, run.baseUrl), { method: 'GET', headers: { Authorization: headers.Authorization } }), { sleep });
    const answer = await readJson(response);
    if (!response.ok) throw new Error(`BytePlus status check failed (${response.status}): ${byteplusErrorText(answer)}`);
    const task = readByteplusTask(answer);
    if (task.state === 'done') { kept.done(); return task.videoUrl; }
    if (task.state === 'failed') { kept.done(); throw new Error(task.message); }
    await sleep(run.pollIntervalMs ?? 5000);
  }
  throw new Error(`BytePlus task ${taskId} did not finish in time. It was not sent again; fetch it from the Activity panel.`);
  } finally {
    kept.stop();
  }
};

const byteplusErrorText = (answer: unknown): string => {
  const data = asRecord(answer);
  const error = asRecord(data.error);
  if (typeof error.message === 'string' && error.message) return error.message;
  if (typeof data.message === 'string' && data.message) return data.message;
  return typeof data.raw === 'string' && data.raw ? data.raw.slice(0, 200) : 'no details';
};
