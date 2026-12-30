import { keepJob, retryCheck } from './paidJobs.ts';
import type { MediaItem } from '../types';
import { getCustomVideoAdapterConfig, type CustomVideoAdapterConfig } from './customVideoAdapter.ts';
import { localAiBridge, localHttp } from './localLlmService.ts';
import { resolveCustomVideoUrl } from './customVideoEndpoint.ts';

type ImageInput = { resumeJobId?: string; prompt: string; aspectRatio?: string; quality?: 'original' | '2k' | '4k'; images?: Array<{ base64: string; mimeType: string }> };
type Download = (url: string) => Promise<{ ok: boolean; base64?: string; contentType?: string; error?: string }>;

/** Read-only queue diagnostics; omit prompts, credentials and download URLs. */
export async function getVeoStudioJobSummary(): Promise<string> {
  const config = getCustomVideoAdapterConfig();
  if (config.protocol !== 'veo-studio' || !config.authValue?.trim()) throw new Error('Configure the VEO Studio connection in Settings first.');
  const response = await localHttp(resolveCustomVideoUrl(config.baseUrl, 'jobs?limit=8'), { headers: { 'X-API-Key': config.authValue }, timeoutMs: 15000 });
  if (!response.ok) throw new Error(`VEO Studio job status returned HTTP ${response.status}.`);
  const data = JSON.parse(response.text);
  const jobs = Array.isArray(data) ? data : data.jobs;
  if (!Array.isArray(jobs)) throw new Error('VEO Studio returned an unexpected job list.');
  if (jobs[0]?.job_id && /^job_[A-Za-z0-9_-]+$/.test(jobs[0].job_id)) {
    const latest = await localHttp(resolveCustomVideoUrl(config.baseUrl, `jobs/${jobs[0].job_id}`), { headers: { 'X-API-Key': config.authValue }, timeoutMs: 15000 });
    if (latest.ok) {
      const detail = JSON.parse(latest.text);
      jobs[0] = { ...jobs[0], status: `${detail.status || jobs[0].status}; done=${detail.done}; success=${detail.success}; outputs=${detail.results?.length || 0}` };
    }
  }
  return jobs.length ? jobs.slice(0, 8).map((job: any) => `${job.job_id || 'Job'}: ${job.status || 'unknown'}${job.error ? ` (${String(job.error).replaceAll(config.authValue!, '[redacted]').slice(0, 180)})` : ''}`).join(' | ') : 'VEO Studio has no recent jobs.';
}

/** Uses the existing local VEO Studio connection, with no credential forwarding to media hosts. */
export async function generateVeoStudioImage(input: ImageInput, options: {
  config?: CustomVideoAdapterConfig; http?: typeof localHttp; download?: Download; sleep?: (ms: number) => Promise<void>;
} = {}): Promise<MediaItem> {
  const config = options.config || getCustomVideoAdapterConfig();
  if (config.protocol !== 'veo-studio' || !config.authValue?.trim()) throw new Error('Configure VEO Studio and its API key in Settings > AI providers > Custom endpoints > Main video connection.');
  if (!input.prompt.trim()) throw new Error('Enter an image prompt.');
  if (!['16:9', '9:16', '1:1', '4:3', '3:4'].includes(input.aspectRatio || '16:9')) throw new Error('VEO Studio image aspect ratio must be 16:9, 9:16, 1:1, 4:3 or 3:4.');
  const images = input.images || [];
  if (images.length > 10) throw new Error('VEO Studio accepts up to 10 image references.');
  if (images.some(image => !/^image\/(png|jpeg|webp)$/.test(image.mimeType))) throw new Error('VEO Studio references must be PNG, JPEG or WEBP.');
  const bridge = localAiBridge()?.downloadVeoVideo;
  if (!options.download && !bridge) throw new Error('VEO Studio image downloads require the updated desktop app.');
  const http = options.http || localHttp;
  const json = async (path: string, body?: unknown) => {
    const send = () => http(resolveCustomVideoUrl(config.baseUrl, path), { headers: { 'X-API-Key': config.authValue! }, body, timeoutMs: 120000 });
    const response = body === undefined ? await retryCheck(send, { sleep: options.sleep }) : await send();
    if (!response.ok) {
      let detail = '';
      try {
        const data = JSON.parse(response.text);
        if (Array.isArray(data.detail)) detail = data.detail.map((item: any) => `${(item.loc || []).join('.')}: ${String(item.msg || '')}`).join('; ');
        else if (typeof data.detail === 'string') detail = data.detail;
      } catch { /* omit raw response bodies */ }
      detail = detail.replaceAll(config.authValue!, '[redacted]').slice(0, 500);
      throw new Error(`VEO Studio image request returned HTTP ${response.status}.${detail ? ` ${detail}` : ' Check its API Engine and image accounts.'}`);
    }
    try { return JSON.parse(response.text); } catch { throw new Error('VEO Studio returned invalid JSON.'); }
  };
  if (input.resumeJobId && !/^job_[A-Za-z0-9_-]+$/.test(input.resumeJobId)) throw new Error('Enter a valid VEO Studio job ID.');
  let job = input.resumeJobId ? { job_id: input.resumeJobId, ...await json(`jobs/${encodeURIComponent(input.resumeJobId)}`) } : await json(images.length ? 'image/image' : 'image/text', {
    prompt: input.prompt, model: 'Nano Banana Pro', aspect_ratio: input.aspectRatio || '16:9', quality: input.quality || 'original',
    ...(images.length ? { images: images.map(image => `data:${image.mimeType};base64,${image.base64}`) } : {}),
  });
  const id = job.job_id;
  if (typeof id !== 'string' || !/^job_[A-Za-z0-9_-]+$/.test(id)) throw new Error('VEO Studio did not return a valid image job ID.');
  const sleep = options.sleep || ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  const kept = keepJob({ provider: 'veo-studio', id, model: 'veo-studio-image', media: 'image', label: input.prompt, statusUrl: resolveCustomVideoUrl(config.baseUrl, `jobs/${encodeURIComponent(id)}`) });
  try {
  for (let attempt = 0; job.done !== true && attempt < (config.maxPolls ?? 120); attempt++) {
    if (['failed', 'cancelled', 'partial'].includes(job.status)) { kept.done(); throw new Error(job.error || `VEO Studio image job ${job.status}.`); }
    await sleep(config.pollIntervalMs ?? 15000);
    job = await json(`jobs/${encodeURIComponent(id)}`);
  }
  if (job.done !== true) throw new Error(`VEO Studio image job ${id} is still running. Check that job before submitting again.`);
  if (job.success !== true) { kept.done(); throw new Error(job.error || 'VEO Studio image generation failed.'); }
  const result = job.results?.find((item: any) => item.download_url && (!item.status || item.status === 'completed'));
  if (!result?.download_url) throw new Error('VEO Studio completed without a downloadable image.');
  const downloaded = await (options.download ? options.download(result.download_url) : bridge!({ url: result.download_url, kind: 'image' }));
  const mime = downloaded.contentType?.split(';')[0].trim().toLowerCase();
  if (!downloaded.ok || !downloaded.base64) throw new Error(downloaded.error || 'VEO Studio image download failed.');
  if (!mime || !/^image\/(png|jpeg|webp)$/.test(mime)) throw new Error('VEO Studio did not return supported image data.');
  const bytes = Uint8Array.from(atob(downloaded.base64), c => c.charCodeAt(0));
  if (!bytes.length) throw new Error('VEO Studio returned an empty image.');
  kept.done();
  return { id: `veo-image-${id}`, name: `veo_studio_${id}.${mime === 'image/jpeg' ? 'jpg' : mime.split('/')[1]}`, type: 'image', source: 'generated', generatedBy: 'VEO Studio Nano Banana Pro', prompt: input.prompt,
    // Data URLs remain readable by the save/collection path even when generation was
    // initiated through Studio Connect's isolated execution boundary.
    url: `data:${mime};base64,${downloaded.base64}` };
  } finally {
    kept.stop();
  }
}
