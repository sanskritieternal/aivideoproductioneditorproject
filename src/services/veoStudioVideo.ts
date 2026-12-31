import { keepJob, retryCheck } from './paidJobs.ts';
import type { MediaItem } from '../types';
import type { CustomVideoAdapterConfig, CustomVideoInput } from './customVideoAdapter.ts';
import { localAiBridge, localHttp } from './localLlmService.ts';
import { customVideoRequestTimeoutMs, resolveCustomVideoUrl } from './customVideoEndpoint.ts';

/** VEO Studio's API Engine answers on port 38108 since v1.6 (seen on 2026-11-13 and again on 2026-11-28); v1.5.8, which the integration was first built against, used 51008. */
export const VEO_STUDIO_DEFAULT_BASE_URL = 'http://127.0.0.1:38108/v1';
export const VEO_STUDIO_OLDER_BASE_URL = 'http://127.0.0.1:51008/v1';

/**
 * The base URL of the VEO Studio that answers on this computer: the current port first, then the older one, or null when neither answers.
 * Any HTTP answer counts (a call without the key is refused, which still shows the engine is there); a refused connection or a timeout does not.
 */
export const detectVeoStudioBaseUrl = async (
  probe: (url: string) => Promise<unknown> = (url) => localHttp(url, { method: 'GET', timeoutMs: 2500 }),
): Promise<string | null> => {
  for (const url of [VEO_STUDIO_DEFAULT_BASE_URL, VEO_STUDIO_OLDER_BASE_URL]) {
    try { await probe(url); return url; } catch { /* nothing answers on this port */ }
  }
  return null;
};

export const createVeoStudioConfig = (baseUrl = VEO_STUDIO_DEFAULT_BASE_URL): CustomVideoAdapterConfig => ({
  protocol: 'veo-studio', baseUrl, submitPath: 'video/text', requestBody: '{"prompt":"{{prompt}}"}',
  authHeader: 'X-API-Key', durationOptions: [4, 6, 8], pollIntervalMs: 15000, maxPolls: 120, quality: '1080',
});

type DownloadResult = { ok: boolean; base64?: string; contentType?: string; error?: string };
type VeoJob = {
  job_id?: string; status?: string; done?: boolean; success?: boolean; error?: string;
  results?: Array<{ status?: string; download_url?: string; error?: string }>;
};

export const generateVeoStudioVideo = async (
  config: CustomVideoAdapterConfig, input: CustomVideoInput,
  options: {
    http?: typeof localHttp; sleep?: (ms: number) => Promise<void>; onProgress?: (message: string) => void;
    download?: (url: string) => Promise<DownloadResult>; isCancelled?: () => boolean;
  } = {},
): Promise<MediaItem> => {
  const bridgeDownload = localAiBridge()?.downloadVeoVideo;
  if (!options.download && !bridgeDownload) throw new Error('VEO Studio video downloads require the updated desktop app.');
  if (!config.authValue?.trim()) throw new Error('Enter your VEO Studio API key in Settings.');
  const duration = input.durationSeconds ?? 8;
  const aspectRatio = input.aspectRatio || '16:9';
  if (![4, 6, 8].includes(duration)) throw new Error('VEO Studio supports 4, 6 or 8 second clips.');
  if (!['16:9', '9:16'].includes(aspectRatio)) throw new Error('VEO Studio supports 16:9 and 9:16 video.');
  if (input.imageBase64 && !/^image\/(png|jpeg|webp)$/.test(input.imageMimeType || '')) throw new Error('VEO Studio needs a PNG, JPEG or WEBP reference image.');
  const http = options.http || localHttp;
  const sleep = options.sleep || ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const headers = { 'X-API-Key': config.authValue };
  const json = async (path: string, body?: unknown): Promise<VeoJob> => {
    const send = () => http(resolveCustomVideoUrl(config.baseUrl, path), { headers, body, timeoutMs: customVideoRequestTimeoutMs(config) });
    // Only a status check is repeated; a submit that fails is never sent twice.
    const response = body === undefined ? await retryCheck(send, { sleep }) : await send();
    if (!response.ok) throw new Error(`VEO Studio returned HTTP ${response.status}. Check the API Engine and account availability.`);
    try { return JSON.parse(response.text); } catch { throw new Error('VEO Studio returned invalid JSON.'); }
  };
  if (input.resumeJobId && !/^job_[A-Za-z0-9_-]+$/.test(input.resumeJobId)) throw new Error('Enter a valid VEO Studio job ID.');
  options.onProgress?.(input.resumeJobId ? 'Resuming the existing VEO Studio job…' : 'Submitting to VEO Studio…');
  let job = input.resumeJobId ? await json(`jobs/${encodeURIComponent(input.resumeJobId)}`) : await json(input.imageBase64 ? 'video/image' : 'video/text', {
    prompt: input.prompt, aspect_ratio: aspectRatio, duration, quality: input.quality || config.quality || '1080', num_videos: 1,
    ...(input.imageBase64 ? { image: `data:${input.imageMimeType};base64,${input.imageBase64}` } : {}),
  });
  const id = job.job_id || input.resumeJobId;
  if (!id || typeof id !== 'string') throw new Error('VEO Studio did not return a job ID.');
  const kept = keepJob({ provider: 'veo-studio', id, model: 'veo-studio', media: 'video', label: input.prompt, statusUrl: resolveCustomVideoUrl(config.baseUrl, `jobs/${encodeURIComponent(id)}`) });
  try {
  for (let attempt = 0; job.done !== true && attempt < (config.maxPolls ?? 120); attempt++) {
    if (options.isCancelled?.()) throw new Error('Cancelled.');
    if (['failed', 'cancelled', 'partial'].includes(job.status || '')) { kept.done(); throw new Error(job.error || `VEO Studio job ${job.status}.`); }
    options.onProgress?.(`VEO Studio job ${id}: ${job.status || 'queued'} (${attempt + 1}/${config.maxPolls ?? 120})`);
    await sleep(config.pollIntervalMs ?? 15000);
    job = await json(`jobs/${encodeURIComponent(id)}`);
  }
  if (job.done !== true) throw new Error(`VEO Studio job ${id} is still running. The polling limit was reached; check it in VEO Studio before submitting again.`);
  if (job.success !== true) { kept.done(); throw new Error(job.error || 'VEO Studio generation failed.'); }
  const result = job.results?.find((item) => item.download_url && (!item.status || item.status === 'completed'));
  if (!result?.download_url) throw new Error('VEO Studio completed without a downloadable video.');
  options.onProgress?.('Downloading VEO Studio video…');
  const downloaded = await (options.download ? options.download(result.download_url) : bridgeDownload!({ url: result.download_url }));
  if (!downloaded.ok || !downloaded.base64) throw new Error(downloaded.error || 'VEO Studio video download failed.');
  const contentType = downloaded.contentType?.split(';')[0].trim().toLowerCase() || 'video/mp4';
  if (!/^(video\/[a-z0-9.+-]+|application\/(octet-stream|mp4|x-mp4))$/.test(contentType)) throw new Error('VEO Studio did not return video data.');
  const mimeType = contentType.startsWith('video/') ? contentType : 'video/mp4';
  const bytes = Uint8Array.from(atob(downloaded.base64), (character) => character.charCodeAt(0));
  if (!bytes.length) throw new Error('VEO Studio returned an empty video.');
  const extension = mimeType === 'video/webm' ? 'webm' : mimeType === 'video/quicktime' ? 'mov' : 'mp4';
  kept.done();
  return { id: `veo-studio-${id}`, name: `veo_studio_${id}.${extension}`, type: 'video', source: 'generated',
    generatedBy: 'VEO Studio', prompt: input.prompt, duration,
    // Keep the downloaded bytes fetchable until the project collector has copied them to disk.
    // A renderer blob URL can become unreachable across live-tool/isolated-world boundaries,
    // which made successful VEO jobs impossible to save after generation.
    url: `data:${mimeType};base64,${downloaded.base64}`,
  };
  } catch (error) {
    if (error instanceof Error && !error.message.includes(id)) error.message = `${error.message} (VEO Studio job ${id}; fetch it from the Activity panel)`;
    throw error;
  } finally {
    kept.stop();
  }
};
