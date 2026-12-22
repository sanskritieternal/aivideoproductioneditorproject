import { directProviderUrl } from './browserDirectCall.ts';
// Ported from the upstream project (UP-016, GPL-3.0 like this project; selective port, strings translated to English).
/**
 * fal audio endpoints:
 *
 * - SAM Audio (Meta Segment Anything Audio, `fal-ai/sam-audio/separate`):
 *   splits a mix by text prompt into the isolated sound and the rest, e.g. the
 *   music, the sound effects or the dialogue of a Seedance/Veo clip. The
 *   endpoint takes audio only (WAV, MP3, FLAC); for a video the audio track is
 *   decoded in the browser and sent as a WAV.
 * - Mirelo SFX 2.0 (`mirelo-ai/sfx2.0/video-to-audio`): sound effects that
 *   follow the picture of a video, 1–4 candidates, up to 10 s each.
 *
 * Local files (blob:, file:, media URLs, base64 payloads) are uploaded to fal
 * storage first when a fal key is set; without one (team BYOK proxy) they go
 * as data URLs, which Mirelo does not accept.
 */
import type { MediaItem } from '../types';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker.ts';
import { runFalQueue, toDataUri } from './falAiService';
import { findPendingJob, listPendingJobs, requestKey } from './providerJobLedger';
import { forgetUpload, knownUpload, uploadOnce } from './falUploadCache';
import { shouldUseByokProxy } from './byokProxyClient';
import { encodeWav } from '../workspaces/sound-pro/engine/wav';
import { LIP_SYNC_RATE, buildLipSyncInput, lipSyncModel, type LipSyncModelId } from './lipSync';
import { getVideoDuration } from '../utils/helpers';
import {
  MIRELO_SFX_MODEL,
  SAM_AUDIO_MODEL,
  audioExtensionFor,
  buildMireloSfxInput,
  buildSamAudioInput,
  findSamAudioPreset,
  isPublicHttpUrl,
  isVideoSource,
  parseMireloSfxOutput,
  parseSamAudioOutput,
  promptSlug,
  resolveSamAudioPrompt,
  type MireloSfxOptions,
  type SamAudioOptions,
} from './falAudioHelpers';

export { SAM_AUDIO_PRESETS, findSamAudioPreset, samAudioRoleForPrompt } from './falAudioHelpers';

export type FalAudioPayload = { base64: string; mimeType: string };
/** A media source: base64 payload or URL (https, blob:, file:, data:, app media URL). */
export type FalMediaSource = FalAudioPayload | string;

const getFalKey = () => (typeof localStorage !== 'undefined' ? localStorage.getItem('fal_api_key') : null);

/** True when fal calls can run: own key, or the team proxy in the browser. */
export const hasFalAudioAccess = (): boolean => Boolean(getFalKey()) || shouldUseByokProxy('fal');

const proxyUrl = (url: string) => directProviderUrl(url, 'fal audio');

const base64ToBlob = (payload: FalAudioPayload): Blob => {
  const match = payload.base64.match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
  const mime = match?.[1] || payload.mimeType || 'application/octet-stream';
  const data = match ? match[3] : payload.base64;
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
};

const blobToDataUri = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.onerror = () => reject(reader.error ?? new Error('The file could not be read.'));
  reader.readAsDataURL(blob);
});

const fetchBlob = async (url: string): Promise<Blob> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The file could not be loaded (${response.status}).`);
  return response.blob();
};

const sourceToBlob = async (source: FalMediaSource): Promise<Blob> => (typeof source === 'string' ? fetchBlob(source) : base64ToBlob(source));

const extFromMime = (mime: string) => {
  const sub = (mime.split('/')[1] || 'bin').split(';')[0].toLowerCase();
  if (sub === 'mpeg') return 'mp3';
  if (sub === 'quicktime') return 'mov';
  if (sub === 'x-wav' || sub === 'wave') return 'wav';
  return sub.replace(/^x-/, '') || 'bin';
};

/** Uploads a file to fal storage (CDN) and returns its public URL. Needs a fal key. */
export const uploadToFalStorage = async (blob: Blob, fileName?: string): Promise<string> => {
  const token = getFalKey();
  if (!token) throw new Error('The fal upload needs the fal API key (Settings).');
  const contentType = blob.type || 'application/octet-stream';
  const name = fileName || `upload-${Date.now()}.${extFromMime(contentType)}`;
  let initiated: { upload_url?: string; file_url?: string } | null = null;
  let lastError: unknown = null;
  for (const host of ['https://rest.alpha.fal.ai', 'https://rest.fal.ai']) {
    try {
      const response = await fetch(proxyUrl(`${host}/storage/upload/initiate?storage_type=fal-cdn-v3`), {
        method: 'POST',
        headers: { Authorization: `Key ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content_type: contentType, file_name: name }),
      });
      if (!response.ok) {
        lastError = new Error(`fal upload (${response.status}): ${await response.text().catch(() => response.statusText)}`);
        continue;
      }
      initiated = await response.json();
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (!initiated?.upload_url || !initiated.file_url) throw lastError instanceof Error ? lastError : new Error('The fal upload could not be started.');
  const put = await fetch(initiated.upload_url, { method: 'PUT', headers: { 'Content-Type': contentType }, body: blob });
  if (!put.ok) throw new Error(`The fal upload failed (${put.status}).`);
  return initiated.file_url;
};

/** A job this close to being dropped from the ledger is not treated as one to pick up: it might expire while the file is read. */
const PICK_UP_MARGIN_MS = 5 * 60 * 1000;

/**
 * Public URL fal can fetch: public https as is, otherwise uploaded (or a data URL when allowed and no key is set).
 * With `lookOnly` nothing is uploaded: the answer is null when the file has no address yet.
 */
const toFalInputUrl = async (source: FalMediaSource | Blob, opts: { fileName: string; allowDataUri: boolean; lookOnly?: boolean }): Promise<string | null> => {
  if (typeof source === 'string' && isPublicHttpUrl(source)) return source;
  if (typeof source === 'string' && source.startsWith('data:') && !getFalKey() && opts.allowDataUri) return source;
  if (!(source instanceof Blob) && typeof source !== 'string' && !getFalKey() && opts.allowDataUri) return toDataUri(source);
  const blob = source instanceof Blob ? source : await sourceToBlob(source);
  const key = getFalKey();
  // The same file keeps its address, so a retry is recognised as the job already running at fal (APP-393).
  if (key && opts.lookOnly) return knownUpload(blob, key, undefined, Date.now() + PICK_UP_MARGIN_MS);
  if (key) return uploadOnce(blob, key, () => uploadToFalStorage(blob, opts.fileName));
  if (opts.allowDataUri) return blobToDataUri(blob);
  throw new Error('Local files need the fal API key for the upload (Settings) or a public https URL.');
};

/** Runs the queue; when it fails and leaves no job to pick up, the uploaded address is not reused. */
const runWithUpload = async (model: string, input: Record<string, unknown>, uploadUrl: string, opts: { pollIntervalMs: number; maxChecks: number }) => {
  try {
    return await runFalQueue(model, input, opts);
  } catch (error) {
    if (!findPendingJob(requestKey('fal', model, input))) forgetUpload(uploadUrl);
    throw error;
  }
};

/**
 * Decodes the audio track of a video (or any audio) in the browser and
 * returns it as a 16-bit WAV, keeping sample rate and up to two channels.
 */
export const extractAudioTrackAsWav = async (source: Blob, opts?: { maxSeconds?: number }): Promise<Blob> => {
  const Ctx = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) as typeof AudioContext | undefined;
  if (!Ctx) throw new Error('Audio decoding is not available here.');
  const ctx = new Ctx();
  try {
    const buffer = await ctx.decodeAudioData(await source.arrayBuffer());
    const maxFrames = Math.floor((opts?.maxSeconds ?? 1800) * buffer.sampleRate);
    const frames = Math.min(buffer.length, maxFrames);
    const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i).subarray(0, frames));
    const bytes = encodeWav(channels, buffer.sampleRate, 'pcm16');
    return new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  } catch (error) {
    throw new Error(`The audio track could not be read (does the video have sound?): ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    ctx.close().catch(() => undefined);
  }
};

const mimeOf = (source: FalMediaSource) => (typeof source === 'string' ? (source.match(/^data:([^;,]+)/)?.[1] ?? null) : source.mimeType);

export type SamAudioSeparateOptions = SamAudioOptions & {
  /** Also return the residual (everything except the prompt). Default: true. */
  includeResidual?: boolean;
  /** Name stem for the result files. */
  sourceName?: string;
  onStatus?: (message: string) => void;
  usage?: UsageTag;
};

/** What is sent for SAM Audio: a public address as it is; anything else is read once, and a video gives its audio track. */
const samAudioSource = async (audio: FalMediaSource, onStatus?: (message: string) => void): Promise<FalMediaSource | Blob> => {
  const url = typeof audio === 'string' ? audio : null;
  const videoByName = isVideoSource(mimeOf(audio), url);
  if (!videoByName && typeof audio === 'string' && isPublicHttpUrl(audio)) return audio;
  const blob = await sourceToBlob(audio);
  if (videoByName || isVideoSource(blob.type, url)) {
    onStatus?.('Extracting the audio track…');
    return extractAudioTrackAsWav(blob);
  }
  return blob;
};

const hasJobFor = (model: string) => listPendingJobs().some((job) => job.model === model);
const isRunning = (model: string, input: Record<string, unknown>) => Boolean(findPendingJob(requestKey('fal', model, input), undefined, Date.now() + PICK_UP_MARGIN_MS));

/** True when this very separation is already running at fal, so running it again only fetches the result (APP-412). */
export const hasPendingSamAudioRun = async (audio: FalMediaSource, prompt: string, opts: SamAudioSeparateOptions = {}): Promise<boolean> => {
  if (!hasJobFor(SAM_AUDIO_MODEL)) return false;
  const url = await toFalInputUrl(await samAudioSource(audio), { fileName: 'look.wav', allowDataUri: true, lookOnly: true });
  return Boolean(url) && isRunning(SAM_AUDIO_MODEL, buildSamAudioInput(url, resolveSamAudioPrompt(prompt), opts));
};

/**
 * Separates one sound from a mix with SAM Audio. `prompt` is a preset
 * (music, sfx, dialogue) or free text ("footsteps", "dog barking").
 * Returns the isolated sound first, then the residual (unless disabled).
 * Video sources are converted to a WAV of their audio track first.
 */
export const separateAudioWithSamAudio = async (
  audio: FalMediaSource,
  prompt: string,
  opts: SamAudioSeparateOptions = {},
): Promise<MediaItem[]> => {
  const resolvedPrompt = resolveSamAudioPrompt(prompt);
  const preset = findSamAudioPreset(prompt);
  const slug = promptSlug(preset?.id ?? resolvedPrompt);
  const input = await samAudioSource(audio, opts.onStatus);
  opts.onStatus?.('Uploading audio…');
  const ext = input instanceof Blob ? extFromMime(input.type || 'audio/wav') : 'wav';
  const audioUrl = await toFalInputUrl(input, { fileName: `sam-audio-source-${Date.now()}.${ext}`, allowDataUri: true });
  opts.onStatus?.(`Separating “${resolvedPrompt}” with SAM Audio…`);
  const output = await runWithUpload(SAM_AUDIO_MODEL, buildSamAudioInput(audioUrl, resolvedPrompt, opts), audioUrl, { pollIntervalMs: 3000, maxChecks: 400 });
  const result = parseSamAudioOutput(output);

  recordUsage({
    provider: 'fal',
    model: SAM_AUDIO_MODEL,
    kind: 'audio',
    units: result.duration ?? 1,
    unitLabel: result.duration ? 'second' : 'request',
    note: `SAM Audio separation: ${resolvedPrompt}`,
    ...usageFields(opts.usage),
  });

  const stamp = Date.now();
  const base = opts.sourceName ? `${promptSlug(opts.sourceName.replace(/\.[a-z0-9]+$/i, ''), 24)}_` : '';
  const items: MediaItem[] = [{
    id: `sam-audio-${stamp}-target`,
    name: `${base}sam_${slug}.${audioExtensionFor(result.target, opts.outputFormat ?? 'wav')}`,
    type: 'audio',
    url: result.target.url,
    source: 'generated',
    generatedBy: 'SAM Audio',
    prompt: resolvedPrompt,
    duration: result.duration ?? undefined,
  }];
  if (result.residual && opts.includeResidual !== false) {
    items.push({
      id: `sam-audio-${stamp}-residual`,
      name: `${base}sam_without_${slug}.${audioExtensionFor(result.residual, opts.outputFormat ?? 'wav')}`,
      type: 'audio',
      url: result.residual.url,
      source: 'generated',
      generatedBy: 'SAM Audio (residual)',
      prompt: `everything except: ${resolvedPrompt}`,
      duration: result.duration ?? undefined,
    });
  }
  return items;
};

export type MireloSfxGenerateOptions = MireloSfxOptions & {
  sourceName?: string;
  onStatus?: (message: string) => void;
  usage?: UsageTag;
};

const videoExtension = (video: FalMediaSource) => (typeof video === 'string' ? (video.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp4') : extFromMime(video.mimeType));

/**
 * The part of the video that starts at `startOffset`. Mirelo 2.0 has no start time of its own, so the desktop app cuts the part out
 * before the upload. The cut gives the same bytes every time, so a running job is found again.
 */
const mireloPart = async (video: FalMediaSource, opts: MireloSfxOptions): Promise<FalMediaSource> => {
  const start = opts.startOffset ?? 0;
  if (!(start > 0.05)) return video;
  const cut = typeof window === 'undefined' ? undefined : window.electron?.media?.cutVideoData;
  if (!cut) throw new Error('This clip starts later in its video, and only the desktop app can cut that part out for Mirelo. Nothing was sent.');
  const blob = await sourceToBlob(video);
  const result = await cut({ data: (await blobToDataUri(blob)).replace(/^[^,]*,/, ''), mimeType: blob.type, start, seconds: opts.duration ?? 10 });
  if (!result.ok || !result.data) throw new Error(`The part of the video could not be cut out: ${result.error || 'unknown error'}`);
  return { base64: result.data, mimeType: 'video/mp4' };
};

/** True when this very Mirelo request is already running at fal (APP-412). */
export const hasPendingMireloRun = async (video: FalMediaSource, opts: MireloSfxGenerateOptions = {}): Promise<boolean> => {
  if (!hasJobFor(MIRELO_SFX_MODEL)) return false;
  const part = await mireloPart(video, opts);
  const url = await toFalInputUrl(part, { fileName: `look.${videoExtension(part)}`, allowDataUri: false, lookOnly: true });
  return Boolean(url) && isRunning(MIRELO_SFX_MODEL, buildMireloSfxInput(url, opts));
};

/**
 * Generates sound effects for a video with Mirelo SFX 2.0 (video-to-audio).
 * Returns one MediaItem per candidate (1–4). The audio covers
 * [startOffset, startOffset + duration] of the video, duration ≤ 10 s.
 */
export const generateSfxWithMirelo = async (
  video: FalMediaSource,
  opts: MireloSfxGenerateOptions = {},
): Promise<MediaItem[]> => {
  if (typeof video !== 'string' && !isVideoSource(video.mimeType)) throw new Error('Mirelo SFX needs a video as the source.');
  opts.onStatus?.('Uploading video…');
  const part = await mireloPart(video, opts);
  const ext = videoExtension(part);
  const videoUrl = await toFalInputUrl(part, { fileName: `mirelo-source-${Date.now()}.${ext}`, allowDataUri: false });
  const input = buildMireloSfxInput(videoUrl, opts);
  opts.onStatus?.(`Generating ${input.num_samples} SFX candidates with Mirelo…`);
  const output = await runWithUpload(MIRELO_SFX_MODEL, input, videoUrl, { pollIntervalMs: 3000, maxChecks: 200 });
  const files = parseMireloSfxOutput(output);
  if (files.length === 0) throw new Error('Mirelo SFX returned no audio.');
  const duration = input.duration as number;

  recordUsage({
    provider: 'fal',
    model: MIRELO_SFX_MODEL,
    kind: 'audio',
    units: duration * files.length,
    unitLabel: 'second',
    note: `Mirelo SFX 2.0 video-to-audio (${files.length} samples)`,
    ...usageFields(opts.usage),
  });

  const stamp = Date.now();
  const base = opts.sourceName ? `${promptSlug(opts.sourceName.replace(/\.[a-z0-9]+$/i, ''), 24)}_` : '';
  const prompt = typeof input.text_prompt === 'string' ? input.text_prompt : undefined;
  return files.map((file, index) => ({
    id: `mirelo-sfx-${stamp}-${index + 1}`,
    name: `${base}mirelo_sfx_${index + 1}.${audioExtensionFor(file, 'wav')}`,
    type: 'audio' as const,
    url: file.url,
    source: 'generated' as const,
    generatedBy: 'Mirelo SFX 2.0',
    prompt,
    duration,
  }));
};

/** The clip or picture on fal's own storage, where its models can read it. */
export const uploadToFal = async (source: Blob, name: string): Promise<string> => (await toFalInputUrl(source, { fileName: `${name}-${Date.now()}.${extFromMime(source.type || 'video/mp4')}`, allowDataUri: false }))!;
/** One long video job that reads an uploaded clip. */
export const runFalClipJob = async (endpoint: string, input: Record<string, unknown>, uploadUrl: string): Promise<string> => {
  const output = await runWithUpload(endpoint, input, uploadUrl, { pollIntervalMs: 5000, maxChecks: 720 });
  const url = (output as { video?: { url?: string } })?.video?.url;
  if (!url) throw new Error('The model returned no video.');
  return url;
};

export type LipSyncRunOptions = {
  modelId: LipSyncModelId;
  /** The part of the video that is used, in seconds. */
  start: number;
  seconds: number;
  /** The recording, already laid on a track of exactly `seconds` (layOnTrack). */
  track: Float32Array;
  onStatus?: (message: string) => void;
  usage?: UsageTag;
};

/**
 * Gives the person in a video the mouth of a recording (plan 103, ADD-01). Only the used part of the video is sent, so only that part is paid.
 * Ask who is in the video (checkLikeness) before calling this.
 */
export const lipSyncVideoWithFal = async (video: FalMediaSource, opts: LipSyncRunOptions): Promise<MediaItem> => {
  const model = lipSyncModel(opts.modelId);
  const seconds = Math.round(opts.seconds * 1000) / 1000;
  const cut = typeof window === 'undefined' ? undefined : window.electron?.media?.cutVideoData;
  if (!cut && opts.start > 0.05) throw new Error('This clip starts later in its video, and only the desktop app can cut that part out. Nothing was sent.');
  opts.onStatus?.('Preparing the clip…');
  const blob = await sourceToBlob(video);
  let part: Blob = blob;
  if (cut) {
    const result = await cut({ data: (await blobToDataUri(blob)).replace(/^[^,]*,/, ''), mimeType: blob.type, start: opts.start, seconds });
    if (!result.ok || !result.data) throw new Error(`The part of the video could not be cut out: ${result.error || 'unknown error'}`);
    part = base64ToBlob({ base64: result.data, mimeType: 'video/mp4' });
  }
  const wav = new Blob([encodeWav([opts.track], LIP_SYNC_RATE, 'pcm16') as BlobPart], { type: 'audio/wav' });
  opts.onStatus?.('Uploading…');
  const videoUrl = await toFalInputUrl(part, { fileName: `lip-sync-${Date.now()}.${extFromMime(part.type || 'video/mp4')}`, allowDataUri: false });
  const audioUrl = await toFalInputUrl(wav, { fileName: `lip-sync-${Date.now()}.wav`, allowDataUri: false });
  opts.onStatus?.(`${model.label} is moving the mouth. This can take a few minutes…`);
  const output = await runWithUpload(model.endpoint, buildLipSyncInput(model.id, videoUrl!, audioUrl!), videoUrl!, { pollIntervalMs: 5000, maxChecks: 720 });
  const url = (output as { video?: { url?: string } })?.video?.url;
  if (!url) throw new Error(`${model.label} returned no video.`);
  const duration = await getVideoDuration(url).catch(() => 0);
  recordUsage({ provider: 'fal', model: model.endpoint, kind: 'video', units: model.units(duration || seconds), unitLabel: model.unitLabel, note: `${model.label} lip sync`, ...usageFields(opts.usage) });
  return { id: `lip-sync-${Date.now()}`, name: `lip_sync_${Date.now()}.mp4`, type: 'video', url, source: 'generated', generatedBy: model.label, duration: duration || undefined };
};
