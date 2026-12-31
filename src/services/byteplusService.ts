import type { MediaItem } from '../types';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker';
import { providerFetch } from './providerAbort';
import { BYTEPLUS_API_KEY_STORAGE_KEY, BYTEPLUS_VIDEO_MODELS, buildByteplusVideoRequest, runByteplusVideo, type ByteplusFetch, type ByteplusVideoModelId } from './byteplusModels';

// BytePlus ModelArk Seedance, the one call a page makes (APP-898). The request, the waiting and the answer readers are in
// byteplusModels.ts (never run against BytePlus with a real key: read the note at the top of that file); this adds the key from Settings,
// the real network call, the download and the usage row.

export const getByteplusApiKey = (): string => {
  try { return (localStorage.getItem(BYTEPLUS_API_KEY_STORAGE_KEY) || '').trim(); } catch { return ''; }
};

export type ByteplusServiceOptions = {
  duration?: number;
  aspectRatio?: string;
  resolution?: string;
  audio?: boolean;
  /** The start frame. */
  startImage?: { base64: string; mimeType: string };
  endImage?: { base64: string; mimeType: string };
  onProgress?: (message: string) => void;
  usage?: UsageTag;
};

const dataUrl = (image: { base64: string; mimeType: string }) => `data:${image.mimeType || 'image/png'};base64,${image.base64}`;

export const generateVideoWithByteplus = async (model: ByteplusVideoModelId, prompt: string, opts: ByteplusServiceOptions = {}): Promise<MediaItem> => {
  const spec = BYTEPLUS_VIDEO_MODELS[model];
  const apiKey = getByteplusApiKey();
  if (!apiKey) throw new Error('BytePlus API key is missing. Add it in Settings → AI providers.');
  const options = {
    duration: opts.duration, aspectRatio: opts.aspectRatio, resolution: opts.resolution, audio: opts.audio ?? true,
    imageUri: opts.startImage ? dataUrl(opts.startImage) : undefined,
    endImageUri: opts.startImage && opts.endImage ? dataUrl(opts.endImage) : undefined,
  };
  const seconds = Number(buildByteplusVideoRequest(model, prompt, options).duration) || spec.minDuration;
  opts.onProgress?.(`Sending to ${spec.label}…`);
  const fetchImpl: ByteplusFetch = (url, init) => providerFetch(url, { ...init, signal: opts.usage?.signal });
  const remote = await runByteplusVideo({ apiKey, model, prompt, options, fetchImpl });
  // The finished video is held by BytePlus for a short time only, so it is copied here; if the copy fails the address itself is used.
  let url = remote;
  try {
    const response = await providerFetch(remote);
    if (response.ok) url = URL.createObjectURL(await response.blob());
  } catch { /* keep the BytePlus address */ }
  // The price of Seedance 2.5 on BytePlus is not known (byteplusModels.ts), so the row is recorded without a provider rate: provider "unknown".
  recordUsage({ provider: 'unknown', model, kind: 'video', units: seconds, unitLabel: 'second', note: `BytePlus ${spec.label}${opts.startImage ? ' image to video' : ' text to video'}`, ...usageFields(opts.usage) });
  return {
    id: `byteplus-${model}-${Date.now()}`,
    name: `byteplus_${model.replace(/[^a-z0-9]+/g, '_')}_${prompt.slice(0, 15) || 'clip'}.mp4`,
    type: 'video',
    url,
    source: 'generated',
    duration: seconds,
    generatedBy: spec.label,
    prompt,
  } as MediaItem;
};
