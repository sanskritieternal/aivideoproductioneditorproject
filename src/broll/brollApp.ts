/** The real services behind the B-roll page. Every paid request passes the spending limits; the price stands beside the button. */
import { mediaKeeper, projectSerial } from '../services/lateResults';
import { planParts, joinParts, wordsOfPart } from '../clipping/transcriptParts';
import { hearingRoute, textRoute } from '../clipping/clippingApp';
import { localFileUrl } from '../clipping/clipTypes';
import { generateTextWithGemini3Pro } from '../services/geminiService';
import { getBulkRoute, routesFor, type BulkRoute } from '../services/bulkQueueRoutes';
import { getCustomVideoAdapterConfig } from '../services/customVideoAdapter';
import type { PriceAsk } from '../services/priceLine';
import { checkSpend, recordSpend } from '../services/spendGuard';
import { startTask } from '../services/taskCenter';
import { transcribeAudioWithSelectedProvider } from '../services/transcriptionService';
import { transcribeClipWordTimings } from '../services/voiceCaptions';
import { createBrollStore, type BrollDeps, type BrollStore } from './brollSession';
import { searchStock } from './stockProviders';

export const videoRoutes = (): BulkRoute[] => routesFor('video');
export const routeSeconds = (route: BulkRoute | undefined, wanted: number): number => {
  const options = route?.durations() ?? [];
  return options.length ? options.reduce((best, option) => (Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best)) : wanted;
};
export const videoPrice = (route: BulkRoute | undefined, seconds: number): PriceAsk => {
  if (route?.id === 'custom-video') return { free: getCustomVideoAdapterConfig().protocol === 'veo-studio' ? 'Counts against your VEO Studio plan.' : 'Your own server: the app does not know its price.' };
  if (!route || route.id.startsWith('ep-')) return { free: 'Your own endpoint: the app does not know its price.' };
  return { label: route.label, kind: 'video', seconds: routeSeconds(route, seconds) };
};
const spendProvider = (routeId = '') => (routeId.startsWith('fal:') ? 'fal' : routeId === 'gemini-omni' ? 'gemini' : routeId || 'custom');

const localPath = (url: string): string => {
  if (!url.startsWith('file:///')) return '';
  const raw = decodeURIComponent(url.slice(8));
  // Keep leading '/' on POSIX (file:///Users/...) while returning 'C:/...' on Windows.
  return /^[a-zA-Z]:\//.test(raw) ? raw : `/${raw}`;
};
let count = 0;

const deps: BrollDeps = {
  search: (provider, words, orientation) => searchStock(provider, words, orientation),
  fetchFile: async (video, onProgress) => {
    const bridge = window.electron?.stockVideo;
    if (!bridge) throw new Error('Stock videos are saved on this computer, so this needs the desktop app.');
    const off = bridge.onProgress((data) => { if (data.id === video.id && data.total) onProgress(data.received / data.total); });
    try {
      const answer = await bridge.download({ provider: video.provider, id: video.id, url: video.fileUrl });
      if (!answer.ok || !answer.path) throw new Error(answer.error || 'The video was not fetched.');
      return localFileUrl(answer.path);
    } finally { off(); }
  },
  hear: async (media, range) => {
    const path = localPath(media.sourceUrl || media.url);
    const clipping = window.electron?.clipping;
    // Not a file on this computer: the whole clip is read, as the caption tools do.
    if (!path || !clipping) return (await transcribeClipWordTimings(media)).wordTimings!;
    const plan = planParts(range.end - range.start);
    const parts = [];
    for (const part of plan) {
      const sound = await clipping.audioPart({ filePath: path, start: range.start + part.start, seconds: part.seconds });
      if (!sound.ok || !sound.base64) throw new Error(sound.error || 'The sound could not be read from the video.');
      parts[part.index] = wordsOfPart(await transcribeAudioWithSelectedProvider({ base64: sound.base64, mimeType: sound.mimeType || 'audio/flac' }), part.seconds).words;
    }
    return joinParts(plan, parts).map((word) => ({ ...word, start: word.start + range.start, end: word.end + range.start }));
  },
  askText: async (prompt) => {
    const route = textRoute();
    if (!route.ready) throw new Error(route.reason || 'Choose a text model in Settings.');
    return generateTextWithGemini3Pro(prompt);
  },
  makeVideo: async (routeId, input, onProgress) => {
    const route = getBulkRoute(routeId);
    if (!route || route.kind !== 'video') throw new Error('Choose a video model.');
    const reason = route.unavailableReason();
    if (reason) throw new Error(reason);
    const item = await route.generate({ prompt: input.prompt, aspectRatio: input.orientation === 'portrait' ? '9:16' : '16:9', seconds: input.seconds }, onProgress);
    return { item, model: route.label };
  },
  spend: (what, routeId, items = 1) => {
    const route = what === 'hear' ? hearingRoute(0) : what === 'text' ? textRoute() : null;
    if (route?.free) return;
    const provider = route?.provider ?? spendProvider(routeId);
    const decision = checkSpend({ items, provider });
    if (!decision.ok) throw new Error(decision.reason);
    recordSpend({ items, provider });
  },
  startTask: (label) => startTask({ label, kind: 'video' }),
  project: projectSerial,
  keepMedia: () => mediaKeeper.bind?.(),
  now: () => new Date().toISOString(),
  newId: () => `${Date.now().toString(36)}-${(count += 1)}`,
};

let store: BrollStore | null = null;
export const brollStore = (): BrollStore => (store ??= createBrollStore(deps));
