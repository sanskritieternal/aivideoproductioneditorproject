import { retryCheck } from './paidJobs.ts';
export type CustomVideoJobState = {
  status: 'pending' | 'complete' | 'failed';
  id?: string;
  videoUrl?: string;
  videoBase64?: string;
  message?: string;
};

export const DEFAULT_CUSTOM_VIDEO_REQUEST_TIMEOUT_SEC = 300;

/** The per-request timeout in ms: the saved setting (30 to 3600 s), or 300 s. Self-hosted models can answer slowly under load; it was a fixed 120 s before 3.2.129. */
export const customVideoRequestTimeoutMs = (config: { requestTimeoutSec?: number }): number => {
  const seconds = Number(config.requestTimeoutSec);
  return Math.round((Number.isFinite(seconds) && seconds >= 30 && seconds <= 3600 ? seconds : DEFAULT_CUSTOM_VIDEO_REQUEST_TIMEOUT_SEC) * 1000);
};

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export const normalizeCustomVideoBaseUrl = (value: string): string => {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new Error('Enter a complete local URL, for example http://127.0.0.1:8000.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !loopbackHosts.has(url.hostname.toLowerCase())) {
    throw new Error('Custom video endpoints must use localhost or 127.0.0.1.');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Put credentials in the API key field, not in the endpoint URL.');
  }
  return url.href.replace(/\/+$/, '');
};

export const resolveCustomVideoUrl = (baseUrl: string, pathOrUrl: string): string => {
  const base = new URL(`${normalizeCustomVideoBaseUrl(baseUrl)}/`);
  if (!pathOrUrl.trim() || pathOrUrl.startsWith('//')) throw new Error('Invalid custom video path.');
  const target = new URL(pathOrUrl, base);
  if (target.origin !== base.origin || target.username || target.password) {
    throw new Error('Custom video requests must stay on the configured local server.');
  }
  return target.href;
};

export const readCustomVideoField = (value: unknown, path: string): unknown => {
  if (!path.trim()) return value;
  const keys = path.replace(/\[(\d+)\]/g, '.$1').replace(/^\./, '').split('.');
  return keys.reduce<unknown>((current, key) => {
    if (!current || typeof current !== 'object') return undefined;
    return Object.prototype.hasOwnProperty.call(current, key) ? (current as Record<string, unknown>)[key] : undefined;
  }, value);
};

export const waitForCustomVideoJob = async (
  initial: CustomVideoJobState,
  poll: (id: string) => Promise<CustomVideoJobState>,
  options: { maxPolls?: number; intervalMs?: number; sleep?: (ms: number) => Promise<void>; onProgress?: (message: string) => void; isCancelled?: () => boolean } = {},
): Promise<CustomVideoJobState> => {
  const maxPolls = options.maxPolls ?? 120;
  const intervalMs = options.intervalMs ?? 3000;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let current = initial;
  for (let attempt = 0; current.status === 'pending' && attempt < maxPolls; attempt++) {
    if (options.isCancelled?.()) throw new Error('Cancelled.');
    if (!current.id) throw new Error('The custom video server returned a pending job without an ID.');
    options.onProgress?.(current.message || `Rendering video (${attempt + 1}/${maxPolls})...`);
    await sleep(intervalMs);
    const id = current.id;
    try {
      current = await retryCheck(() => poll(id), { sleep });
    } catch (error) {
      if (error instanceof Error && !error.message.includes(id)) error.message = `${error.message} (job ${id})`;
      throw error;
    }
  }
  if (current.status === 'pending') throw new Error('The custom video server did not finish before the polling limit.');
  if (current.status === 'failed') throw new Error(current.message || 'Custom video generation failed.');
  if (!current.videoUrl && !current.videoBase64) throw new Error('The custom video server completed without a video.');
  return current;
};
