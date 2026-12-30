import type { MediaItem } from '../types';
import { forgetJob } from './providerJobLedger.ts';
import { keepJob } from './paidJobs.ts';
import { generateVeoStudioVideo } from './veoStudioVideo.ts';
import { localHttp, type LocalHttpResult } from './localLlmService.ts';
import { DEFAULT_CUSTOM_VIDEO_REQUEST_TIMEOUT_SEC, customVideoRequestTimeoutMs, normalizeCustomVideoBaseUrl, readCustomVideoField, resolveCustomVideoUrl, waitForCustomVideoJob, type CustomVideoJobState } from './customVideoEndpoint.ts';
import { trackTask } from './taskCenter.ts';

/** A declarative mapping for a self-hosted JSON video API. No executable user code is evaluated. */
export type CustomVideoAdapterConfig = {
  protocol?: 'json' | 'veo-studio';
  quality?: '720' | '1080';
  baseUrl: string;
  model?: string;
  submitPath: string;
  requestBody: string;
  statusPath?: string;
  downloadPath?: string;
  jobIdField?: string;
  statusField?: string;
  completeValues?: string[];
  failureValues?: string[];
  videoUrlField?: string;
  videoBase64Field?: string;
  errorField?: string;
  authHeader?: string;
  authValue?: string;
  pollIntervalMs?: number;
  maxPolls?: number;
  /** How long one request to the video server (submit, status check) may take before it counts as timed out. */
  requestTimeoutSec?: number;
  durationOptions?: number[];
};

export { DEFAULT_CUSTOM_VIDEO_REQUEST_TIMEOUT_SEC, customVideoRequestTimeoutMs };

export type CustomVideoInput = {
  resumeJobId?: string;
  prompt: string;
  model?: string;
  durationSeconds?: number;
  aspectRatio?: string;
  imageBase64?: string;
  imageMimeType?: string;
  /** VEO Studio API Engine only: the size of this clip. It wins over the Video quality saved in Settings. */
  quality?: '720' | '1080';
};

const CONFIG_STORAGE_KEY = 'custom_video_adapter_v1';
const DEFAULT_DURATION_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30];

/** The auth value lives in a slot of its own, which the desktop app keeps in the encrypted store (secretStorage.ts), not inside the settings JSON. */
export const CUSTOM_VIDEO_AUTH_STORAGE_KEY = 'custom_video_adapter_auth_v1';

export const getCustomVideoAdapterConfig = (): CustomVideoAdapterConfig => {
  const empty: CustomVideoAdapterConfig = { baseUrl: '', submitPath: '', requestBody: '{"prompt":"{{prompt}}"}' };
  if (typeof window === 'undefined') return empty;
  try {
    const stored = JSON.parse(window.localStorage.getItem(CONFIG_STORAGE_KEY) || '{}') as Partial<CustomVideoAdapterConfig>;
    // A version that kept the auth value inside the JSON: move it to its own slot once.
    if (typeof stored.authValue === 'string' && stored.authValue) {
      if (!window.localStorage.getItem(CUSTOM_VIDEO_AUTH_STORAGE_KEY)) window.localStorage.setItem(CUSTOM_VIDEO_AUTH_STORAGE_KEY, stored.authValue);
      const { authValue: _moved, ...rest } = stored;
      window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(rest));
      stored.authValue = undefined;
    }
    const authValue = window.localStorage.getItem(CUSTOM_VIDEO_AUTH_STORAGE_KEY) || undefined;
    return { ...empty, ...stored, ...(authValue ? { authValue } : {}) };
  } catch { return empty; }
};

export const setCustomVideoAdapterConfig = (config: CustomVideoAdapterConfig): void => {
  if (typeof window === 'undefined') return;
  validateCustomVideoAdapterConfig(config);
  const { authValue, ...rest } = config;
  window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(rest));
  if (authValue) window.localStorage.setItem(CUSTOM_VIDEO_AUTH_STORAGE_KEY, authValue);
  else window.localStorage.removeItem(CUSTOM_VIDEO_AUTH_STORAGE_KEY);
};

export const isCustomVideoAdapterReady = (config = getCustomVideoAdapterConfig()): boolean => {
  try { validateCustomVideoAdapterConfig(config, true); return true; }
  catch { return false; }
};

export type CustomVideoPingResult = { ok: boolean; message: string };

/** A lightweight reachability check for the configured base URL - any HTTP response (even an
 * error status) means the server process is up, which is most of what burns a generation
 * attempt on a dead/misconfigured connection before the user even submits a prompt. */
export const pingCustomVideoAdapter = async (config = getCustomVideoAdapterConfig()): Promise<CustomVideoPingResult> => {
  const baseUrl = config.baseUrl?.trim();
  if (!baseUrl) return { ok: false, message: 'No base URL configured.' };
  let url: string;
  try {
    url = normalizeCustomVideoBaseUrl(baseUrl);
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
  try {
    const result = await localHttp(url, { method: 'GET', timeoutMs: 8000 });
    return { ok: true, message: `Reachable (HTTP ${result.status}).` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
};

export const getCustomVideoDurationConfig = (config = getCustomVideoAdapterConfig()): { supported: true; options: number[]; fallback: number } => {
  if (config.protocol === 'veo-studio') return { supported: true, options: [4, 6, 8], fallback: 8 };
  const configured = Array.isArray(config.durationOptions) ? config.durationOptions : [];
  const valid = configured.length > 0 && configured.length <= 100 && configured.every((seconds) => Number.isInteger(seconds) && seconds >= 1 && seconds <= 3600);
  const options = valid ? [...new Set(configured)].sort((a, b) => a - b) : [...DEFAULT_DURATION_OPTIONS];
  const fallback = options.reduce((best, seconds) => Math.abs(seconds - 5) < Math.abs(best - 5) ? seconds : best, options[0]);
  return { supported: true, options, fallback };
};

type Http = typeof localHttp;

const renderTemplate = (template: string, values: Record<string, string | number>): string =>
  template.replace(/\{\{([a-zA-Z][a-zA-Z0-9]*)\}\}/g, (_match, key: string) => {
    if (!(key in values)) throw new Error(`Unknown custom video placeholder: ${key}.`);
    return String(values[key]);
  });

const renderBody = (template: string, values: Record<string, string | number>): unknown => {
  let body: unknown;
  try { body = JSON.parse(template); }
  catch { throw new Error('Custom video request body must be valid JSON.'); }
  const render = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(render);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, render(entry)]));
    if (typeof value !== 'string') return value;
    const exact = /^\{\{([a-zA-Z][a-zA-Z0-9]*)\}\}$/.exec(value);
    if (exact) {
      if (!(exact[1] in values)) throw new Error(`Unknown custom video placeholder: ${exact[1]}.`);
      return values[exact[1]];
    }
    return renderTemplate(value, values);
  };
  return render(body);
};

/** Validate the saved mapping without sending a request to the user's server. */
export const validateCustomVideoAdapterConfig = (config: CustomVideoAdapterConfig, requireComplete = false): void => {
  if (config.protocol && !['json', 'veo-studio'].includes(config.protocol)) throw new Error('Unknown custom video API type.');
  if (config.requestTimeoutSec !== undefined && (!Number.isFinite(config.requestTimeoutSec) || config.requestTimeoutSec < 30 || config.requestTimeoutSec > 3600)) throw new Error('Request timeout must be between 30 and 3600 seconds.');
  if (config.protocol === 'veo-studio') {
    if (config.baseUrl?.trim()) normalizeCustomVideoBaseUrl(config.baseUrl);
    else if (requireComplete) throw new Error('Set the VEO Studio base URL.');
    if (requireComplete && !config.authValue?.trim()) throw new Error('Enter your VEO Studio API key.');
    if (config.quality && !['720', '1080'].includes(config.quality)) throw new Error('VEO Studio supports 720 or 1080 quality.');
    if (config.maxPolls !== undefined && (!Number.isInteger(config.maxPolls) || config.maxPolls < 1)) throw new Error('Polling limit must be a positive integer.');
    if (config.pollIntervalMs !== undefined && (!Number.isFinite(config.pollIntervalMs) || config.pollIntervalMs < 10000)) throw new Error('VEO Studio polling must be at least 10 seconds.');
    return;
  }
  if (requireComplete && (!config.baseUrl?.trim() || !config.submitPath?.trim())) {
    throw new Error('Set the custom video base URL and submit path before using it.');
  }
  const baseUrl = config.baseUrl?.trim();
  if (baseUrl) normalizeCustomVideoBaseUrl(baseUrl);
  if (!config.requestBody?.trim()) throw new Error('Set the custom video JSON request body.');
  const sampleValues = {
    prompt: 'test', model: 'test', durationSeconds: 5, aspectRatio: '16:9',
    imageBase64: '', imageMimeType: '', jobId: 'test-job',
  };
  renderBody(config.requestBody, sampleValues);
  for (const path of [config.submitPath, config.statusPath, config.downloadPath]) {
    if (!path?.trim()) continue;
    const rendered = renderTemplate(path, sampleValues);
    if (baseUrl) resolveCustomVideoUrl(baseUrl, rendered);
  }
  if ((config.authHeader && !config.authValue) || (!config.authHeader && config.authValue)) {
    throw new Error('Set both an authentication header and value.');
  }
  if (config.authHeader && !/^[A-Za-z0-9-]+$/.test(config.authHeader)) {
    throw new Error('Invalid authentication header name.');
  }
  if (config.maxPolls !== undefined && (!Number.isInteger(config.maxPolls) || config.maxPolls < 1)) {
    throw new Error('Custom video polling limit must be a positive integer.');
  }
  if (config.pollIntervalMs !== undefined && (!Number.isFinite(config.pollIntervalMs) || config.pollIntervalMs < 0)) {
    throw new Error('Custom video polling interval cannot be negative.');
  }
  if (config.durationOptions !== undefined && (!Array.isArray(config.durationOptions) || config.durationOptions.length < 1 || config.durationOptions.length > 100 || config.durationOptions.some((seconds) => !Number.isInteger(seconds) || seconds < 1 || seconds > 3600))) {
    throw new Error('Custom video durations must contain 1–100 whole-second values between 1 and 3600.');
  }
};

const fieldString = (value: unknown, path?: string): string => {
  if (!path) return '';
  const field = readCustomVideoField(value, path);
  return typeof field === 'string' || typeof field === 'number' ? String(field) : '';
};

const parseJson = (result: LocalHttpResult): unknown => {
  if (!result.ok) throw new Error(`Custom video server returned HTTP ${result.status}: ${result.text.slice(0, 500)}`);
  try { return JSON.parse(result.text); }
  catch { throw new Error('Custom video server did not return valid JSON.'); }
};

const parseState = (payload: unknown, config: CustomVideoAdapterConfig, previousId?: string): CustomVideoJobState => {
  const id = fieldString(payload, config.jobIdField) || previousId;
  const status = fieldString(payload, config.statusField).toLowerCase();
  const videoUrl = fieldString(payload, config.videoUrlField);
  const videoBase64 = fieldString(payload, config.videoBase64Field);
  const message = fieldString(payload, config.errorField);
  if (status && (config.failureValues?.length ? config.failureValues : ['failed', 'error', 'cancelled']).some((value) => value.toLowerCase() === status)) {
    return { status: 'failed', id, message };
  }
  if (status && (config.completeValues?.length ? config.completeValues : ['complete', 'completed', 'succeeded', 'success']).some((value) => value.toLowerCase() === status)) {
    return { status: 'complete', id, videoUrl, videoBase64, message };
  }
  if (videoUrl || videoBase64) return { status: 'complete', id, videoUrl, videoBase64 };
  if (!config.statusPath || !id) throw new Error(message || 'Custom video response has no video or pollable job ID. Check the response field mapping.');
  return { status: 'pending', id, message };
};

const generateWithCustomVideoAdapterInner = async (
  config: CustomVideoAdapterConfig,
  input: CustomVideoInput,
  options: { http?: Http; sleep?: (ms: number) => Promise<void>; onProgress?: (message: string) => void; isCancelled?: () => boolean } = {},
): Promise<MediaItem> => {
  validateCustomVideoAdapterConfig(config, true);
  if (!input.prompt.trim()) throw new Error('Enter a video prompt.');
  if (config.protocol === 'veo-studio') return generateVeoStudioVideo(config, input, options);
  const http = options.http || localHttp;
  const headers = config.authHeader ? { [config.authHeader]: config.authValue! } : undefined;
  const values: Record<string, string | number> = {
    prompt: input.prompt,
    model: input.model || config.model || '',
    durationSeconds: input.durationSeconds ?? 5,
    aspectRatio: input.aspectRatio || '16:9',
    imageBase64: input.imageBase64 || '',
    imageMimeType: input.imageMimeType || '',
  };
  const withDownloadPath = (state: CustomVideoJobState): CustomVideoJobState => {
    if (state.status !== 'complete' || state.videoUrl || state.videoBase64 || !config.downloadPath?.trim()) return state;
    const pathValues = state.id ? { ...values, jobId: encodeURIComponent(state.id) } : values;
    return { ...state, videoUrl: renderTemplate(config.downloadPath, pathValues) };
  };
  const submitUrl = resolveCustomVideoUrl(config.baseUrl, renderTemplate(config.submitPath, values));
  options.onProgress?.('Submitting to custom video server…');
  const submitted = await http(submitUrl, { method: 'POST', headers, body: renderBody(config.requestBody, values), timeoutMs: customVideoRequestTimeoutMs(config) });
  let state: CustomVideoJobState;
  if (submitted.base64) {
    if (!submitted.ok) throw new Error(`Custom video server returned HTTP ${submitted.status}.`);
    state = { status: 'complete', videoBase64: submitted.base64 };
  } else {
    state = withDownloadPath(parseState(parseJson(submitted), config));
  }
  // A server may refuse at once: say its reason, instead of going on to download a video that was never made.
  if (state.status === 'failed') throw new Error(state.message || 'The custom video server reported that the job failed.');
  let keptKey = '';
  if (state.status === 'pending') {
    const kept = state.id ? keepJob({ provider: 'custom-video', id: state.id, model: config.model || 'custom video', media: 'video', label: input.prompt, statusUrl: resolveCustomVideoUrl(config.baseUrl, renderTemplate(config.statusPath!, { ...values, jobId: encodeURIComponent(state.id) })) }) : null;
    keptKey = kept ? `custom-video:${state.id}` : '';
    try {
    state = await waitForCustomVideoJob(state, async (id) => {
      const pollUrl = resolveCustomVideoUrl(config.baseUrl, renderTemplate(config.statusPath!, { ...values, jobId: encodeURIComponent(id) }));
      const response = await http(pollUrl, { headers, timeoutMs: customVideoRequestTimeoutMs(config) });
      if (response.base64 && !response.ok) throw new Error(`Custom video server returned HTTP ${response.status}.`);
      return response.base64 ? { status: 'complete', id, videoBase64: response.base64 } : withDownloadPath(parseState(parseJson(response), config, id));
    }, { maxPolls: config.maxPolls, intervalMs: config.pollIntervalMs, sleep: options.sleep, onProgress: options.onProgress, isCancelled: options.isCancelled });
    } finally {
      kept?.stop();
    }
  }
  let base64: string;
  let mimeType = 'video/mp4';
  if (state.videoBase64) {
    const embedded = /^data:([^;,]+);base64,([\s\S]*)$/i.exec(state.videoBase64);
    if (state.videoBase64.startsWith('data:') && !embedded) throw new Error('Custom video response has an invalid base64 data URL.');
    if (embedded) {
      if (!/^video\/[a-z0-9.+-]+$/i.test(embedded[1])) throw new Error('Custom video response is not video data.');
      mimeType = embedded[1].toLowerCase();
    }
    base64 = embedded ? embedded[2] : state.videoBase64;
  } else {
    const downloadUrl = resolveCustomVideoUrl(config.baseUrl, state.videoUrl!);
    options.onProgress?.('Downloading custom video…');
    const downloaded = await http(downloadUrl, { headers, timeoutMs: 300000 });
    if (!downloaded.ok) throw new Error(`Custom video download returned HTTP ${downloaded.status}.`);
    if (!downloaded.base64) throw new Error('Custom video download did not return binary video data.');
    const contentType = downloaded.contentType?.split(';')[0].toLowerCase() || 'video/mp4';
    if (!/^(video\/[a-z0-9.+-]+|application\/(octet-stream|mp4|x-mp4))$/.test(contentType)) {
      throw new Error(`Custom video download returned ${contentType}, not video.`);
    }
    mimeType = contentType === 'application/octet-stream' ? 'video/mp4' : contentType;
    base64 = downloaded.base64;
  }
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const extension = mimeType === 'video/webm' ? 'webm' : mimeType === 'video/quicktime' ? 'mov' : 'mp4';
  if (keptKey) forgetJob(keptKey);
  return {
    id: `custom-video-${Date.now()}`,
    name: `custom_video_${Date.now()}.${extension}`,
    type: 'video',
    source: 'generated',
    generatedBy: input.model || config.model ? `Custom video (${input.model || config.model})` : 'Custom video',
    prompt: input.prompt,
    duration: input.durationSeconds,
    url,
  };
};

export const generateWithCustomVideoAdapter = async (
  config: CustomVideoAdapterConfig,
  input: CustomVideoInput,
  options: { http?: Http; sleep?: (ms: number) => Promise<void>; onProgress?: (message: string) => void } = {},
): Promise<MediaItem> => {
  let cancelled = false;
  return trackTask({
    label: config.protocol === 'veo-studio' ? 'VEO Studio video' : `Custom video${config.model ? ` · ${config.model}` : ''}`,
    kind: 'video',
    provider: config.protocol === 'veo-studio' ? 'veo-studio' : 'custom',
    estimatedMs: 180_000,
    message: input.resumeJobId ? 'Resuming existing job…' : 'Preparing request…',
    cancel: () => { cancelled = true; },
  }, (task) => generateWithCustomVideoAdapterInner(config, input, {
    ...options,
    onProgress: (message) => {
      task.update({ message });
      options.onProgress?.(message);
    },
    isCancelled: () => cancelled,
  }));
};
