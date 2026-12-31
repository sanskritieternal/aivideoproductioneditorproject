// The Fetch button of the unfinished-jobs list (audit WP-32): asks the provider about one kept job and brings its file in.
import type { MediaItem } from '../types';
import { checkKeptJob } from './paidJobs.ts';
import { forgetJob, type PendingJob } from './providerJobLedger.ts';

/** The setting that holds each provider's key, and how that provider wants it sent. */
const KEYS: Record<string, [string, (key: string) => Record<string, string>]> = {
  fal: ['fal_api_key', (key) => ({ Authorization: `Key ${key}` })],
  replicate: ['replicate_api_key', (key) => ({ Authorization: `Bearer ${key}` })],
  byteplus: ['byteplus_api_key', (key) => ({ Authorization: `Bearer ${key}` })],
  sonilo: ['sonilo_api_key', (key) => ({ Authorization: `Bearer ${key}` })],
  sonauto: ['sonauto_api_key', (key) => ({ Authorization: `Bearer ${key}` })],
  machgen: ['machgen_api_key', (key) => ({ Authorization: `Bearer ${key}` })],
  higgsfield: ['higgsfield_api_key', (key) => ({ Authorization: `Key ${key}` })],
  ltx: ['ltx_api_key', (key) => ({ Authorization: `Bearer ${key}` })],
  runway: ['runway_api_key', (key) => ({ Authorization: `Bearer ${key}`, 'X-Runway-Version': '2024-11-06' })],
  worldlabs: ['worldlabs_api_key', (key) => ({ 'WLT-Api-Key': key })],
};

const authFor = async (job: PendingJob): Promise<Record<string, string>> => {
  if (job.provider === 'custom-video') {
    const config = (await import('./customVideoAdapter.ts')).getCustomVideoAdapterConfig();
    return config.authHeader && config.authValue ? { [config.authHeader]: config.authValue } : {};
  }
  if (job.provider === 'endpoint') {
    const { readEndpoints, readEndpointKey } = await import('./customEndpoints.ts');
    const { endpointAuthHeaders, mappingFor } = await import('./endpointRunner.ts');
    const endpoint = readEndpoints().find((entry) => entry.id === job.model);
    if (!endpoint) throw new Error('The endpoint of this job is not set up any more.');
    return endpointAuthHeaders(mappingFor(endpoint), readEndpointKey(endpoint.id));
  }
  const entry = KEYS[job.provider];
  if (!entry) return {};
  const key = (localStorage.getItem(entry[0]) || '').trim();
  if (!key) throw new Error(`Add your ${job.provider} key in Settings, then press Fetch again.`);
  return entry[1](key);
};

const ownServerFetch = async (): Promise<typeof fetch> => {
  const { localHttp } = await import('./localLlmService.ts');
  return (async (url: RequestInfo | URL, init?: RequestInit) => {
    const reply = await localHttp(String(url), { headers: init?.headers as Record<string, string>, timeoutMs: 300000 });
    return {
      ok: reply.ok, status: reply.status,
      json: async () => JSON.parse(reply.text || '{}'),
      blob: async () => new Blob([Uint8Array.from(atob(reply.base64 || ''), (c) => c.charCodeAt(0))], { type: reply.contentType || '' }),
    } as Response;
  }) as typeof fetch;
};

export type FetchOutcome = { message: string; item?: MediaItem; link?: string };

const asDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export const fetchPaidJob = async (job: PendingJob): Promise<FetchOutcome> => {
  const media = job.media || 'video';
  if (job.provider === 'veo-studio') {
    const item = media === 'image'
      ? await (await import('./veoStudioImage.ts')).generateVeoStudioImage({ prompt: job.label || 'Fetched picture', resumeJobId: job.requestId })
      : await (await import('./veoStudioVideo.ts')).generateVeoStudioVideo((await import('./customVideoAdapter.ts')).getCustomVideoAdapterConfig(), { prompt: job.label || 'Fetched clip', resumeJobId: job.requestId });
    return { message: 'Fetched. It is in the Media Bin.', item };
  }
  const headers = await authFor(job);
  // The user's own endpoints are reached the way they were submitted to: through the desktop app's request bridge.
  const own = job.provider === 'endpoint' || job.provider === 'custom-video';
  const send = own ? await ownServerFetch() : fetch;
  const result = await checkKeptJob(job, () => headers, send);
  if (result.state === 'running') return { message: 'Still running at the provider. Try again in a little while.' };
  if (result.state === 'failed') return { message: `The job failed at the provider: ${result.message}` };
  if (media === 'world') {
    return { message: 'The world is ready. Open World Labs to see it.', link: result.url };
  }
  const response = await send(result.url, result.headers ? { headers: result.headers } : undefined);
  if (!response.ok) throw new Error(`The download failed (${response.status}). The job stays in the list.`);
  const blob = await response.blob();
  const extension = blob.type.split('/')[1]?.split(';')[0].replace('mpeg', 'mp3').replace('jpeg', 'jpg') || { video: 'mp4', audio: 'mp3', image: 'png', world: 'bin' }[media];
  const kind = /^(video|audio|image)\//.exec(blob.type)?.[1] as MediaItem['type'] | undefined;
  const item: MediaItem = {
    id: `fetched-${job.requestId}`, name: `${job.provider}_${job.requestId.slice(-8)}.${extension}`, type: kind || media,
    url: await asDataUrl(blob), source: 'generated', generatedBy: job.model, ...(job.label ? { prompt: job.label } : {}),
  };
  forgetJob(job.key);
  return { message: 'Fetched. It is in the Media Bin.', item };
};
