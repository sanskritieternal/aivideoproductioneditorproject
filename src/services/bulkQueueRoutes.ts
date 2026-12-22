// Routes the bulk queue can send a row to. Video: the Custom video connection (VEO Studio or a
// self-hosted endpoint), Gemini Omni Flash, and the Video page's fal/Higgsfield catalog models.
// Images: VEO Studio images, Nano Banana 2 and Nano Banana 3 (the Image page's Google routes).
// Provider code is loaded only when a row runs.
import { OMNI_DURATIONS } from './geminiInteractions.ts';
import type { MediaItem } from '../types';
import type { UsageTag } from '../utils/usageTracker.ts';
import type { BulkKind, BulkRow } from './bulkQueue.ts';
import { getCustomVideoAdapterConfig, getCustomVideoDurationConfig, isCustomVideoAdapterReady } from './customVideoAdapter.ts';
import { listEndpointChoices, type EndpointChoice } from './customEndpoints.ts';
import { endpointTakesImage, endpointVideoShape } from './endpointRunner.ts';
import { FAL_VIDEO_CATALOG, getFalVideoCatalogEntry, pickCatalogAspect, pickCatalogDuration } from './falVideoCatalog.ts';

export type BulkRoute = {
  id: string;
  kind: BulkKind;
  label: string;
  /** Why the route cannot run yet, or null when it can (as far as the app can tell without a request). */
  unavailableReason: () => string | null;
  aspectRatios: () => string[];
  /** Video lengths the route accepts; empty for images. */
  durations: () => number[];
  /** True when the route can start a clip from a picture (the last frame of the clip before it, in the explainer's stickman path). */
  takesStartImage?: () => boolean;
  generate: (row: Pick<BulkRow, 'prompt' | 'aspectRatio' | 'seconds'> & { startImage?: { base64: string; mimeType: string } }, onProgress?: (message: string) => void, usage?: UsageTag) => Promise<MediaItem>;
};

const nearest = (options: number[], wanted: number) =>
  options.length ? options.reduce((best, option) => (Math.abs(option - wanted) < Math.abs(best - wanted) ? option : best), options[0]) : wanted;
const pickAspect = (options: string[], wanted: string) => {
  if (options.includes(wanted)) return wanted;
  if (/^(9:16|3:4)$/.test(wanted)) return options.find((entry) => entry === '9:16') || options[0];
  return options.find((entry) => entry === '16:9') || options[0];
};

const storedKey = (key: string) => { try { return Boolean(globalThis.localStorage?.getItem(key)); } catch { return false; } };

const customVideo: BulkRoute = {
  id: 'custom-video',
  kind: 'video',
  get label() { return getCustomVideoAdapterConfig().protocol === 'veo-studio' ? 'VEO Studio (Custom video)' : 'Custom video endpoint'; },
  unavailableReason: () => (isCustomVideoAdapterReady() ? null : 'Connect VEO Studio or another server in Settings → AI providers → Custom endpoints → Main video connection.'),
  aspectRatios: () => (getCustomVideoAdapterConfig().protocol === 'veo-studio' ? ['16:9', '9:16'] : ['16:9', '9:16', '1:1']),
  durations: () => getCustomVideoDurationConfig().options,
  takesStartImage: () => getCustomVideoAdapterConfig().protocol === 'veo-studio',
  generate: async (row, onProgress) => {
    const adapter = await import('./customVideoAdapter.ts');
    const config = adapter.getCustomVideoAdapterConfig();
    if (!adapter.isCustomVideoAdapterReady(config)) throw new Error(customVideo.unavailableReason() || 'Custom video is not set up.');
    const durations = adapter.getCustomVideoDurationConfig(config);
    return adapter.generateWithCustomVideoAdapter(config, {
      prompt: row.prompt,
      durationSeconds: nearest(durations.options, row.seconds),
      aspectRatio: pickAspect(customVideo.aspectRatios(), row.aspectRatio),
      ...(row.startImage && config.protocol === 'veo-studio' ? { imageBase64: row.startImage.base64, imageMimeType: row.startImage.mimeType } : {}),
    }, { onProgress });
  },
};

const geminiOmni: BulkRoute = {
  id: 'gemini-omni',
  kind: 'video',
  label: 'Gemini Omni Flash',
  unavailableReason: () => null,
  aspectRatios: () => ['16:9', '9:16'],
  durations: () => [...OMNI_DURATIONS],
  generate: async (row, onProgress, usage) => {
    const { generateVideoWithVeo } = await import('./geminiService');
    return generateVideoWithVeo(row.prompt, onProgress || (() => undefined), row.aspectRatio === '9:16' ? '9:16' : '16:9', undefined, undefined, undefined, undefined, usage, nearest(OMNI_DURATIONS, row.seconds));
  },
};

const catalogRoutes: BulkRoute[] = FAL_VIDEO_CATALOG.filter((entry) => entry.paths.text).map((entry) => ({
  id: `fal:${entry.id}`,
  kind: 'video' as const,
  label: entry.label,
  unavailableReason: () => (storedKey('fal_api_key') || storedKey('higgsfield_api_key') ? null : 'Add a fal.ai (or Higgsfield) key in Settings.'),
  aspectRatios: () => entry.aspectRatios,
  durations: () => entry.durations,
  generate: async (row, _onProgress, usage) => {
    const { generateCatalogVideo } = await import('./videoCatalogRouter');
    const found = getFalVideoCatalogEntry(entry.id)!;
    return generateCatalogVideo(entry.id, row.prompt, { duration: pickCatalogDuration(found, row.seconds), aspectRatio: pickCatalogAspect(found, row.aspectRatio), usage });
  },
}));

const veoStudioImage: BulkRoute = {
  id: 'veo-studio-image',
  kind: 'image',
  label: 'VEO Studio image (Nano Banana Pro)',
  unavailableReason: () => {
    const config = getCustomVideoAdapterConfig();
    return config.protocol === 'veo-studio' && config.authValue?.trim() ? null : 'Connect VEO Studio and its API key in Settings → AI providers → Custom endpoints → Main video connection.';
  },
  aspectRatios: () => ['16:9', '9:16', '1:1', '4:3', '3:4'],
  durations: () => [],
  generate: async (row) => {
    const { generateVeoStudioImage } = await import('./veoStudioImage.ts');
    return generateVeoStudioImage({ prompt: row.prompt, aspectRatio: pickAspect(veoStudioImage.aspectRatios(), row.aspectRatio) });
  },
};

const nanoBanana: BulkRoute = {
  id: 'nano-banana-2',
  kind: 'image',
  label: 'Nano Banana 2 (Gemini)',
  unavailableReason: () => null,
  aspectRatios: () => ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'],
  durations: () => [],
  generate: async (row, _onProgress, usage) => {
    const { generateImageWithNano } = await import('./geminiService');
    return generateImageWithNano(row.prompt, { aspectRatio: row.aspectRatio, usage });
  },
};

const imagen: BulkRoute = {
  id: 'imagen-4',
  kind: 'image',
  label: 'Nano Banana 3 (Gemini)',
  unavailableReason: () => null,
  aspectRatios: () => ['16:9', '9:16', '1:1', '4:3', '3:4'],
  durations: () => [],
  generate: async (row, _onProgress, usage) => {
    const { generateImageWithNanoBanana3 } = await import('./geminiService');
    return generateImageWithNanoBanana3(row.prompt, pickAspect(imagen.aspectRatios(), row.aspectRatio) as '16:9', usage);
  },
};

export const BULK_ROUTES: BulkRoute[] = [customVideo, geminiOmni, ...catalogRoutes, veoStudioImage, nanoBanana, imagen];

const endpointRoute = (choice: EndpointChoice, kind: BulkKind): BulkRoute => {
  const shape = kind === 'video' ? endpointVideoShape(choice.endpoint, choice.modelId) : null;
  return {
    id: choice.id,
    kind,
    label: choice.label,
    unavailableReason: () => null,
    aspectRatios: () => shape?.aspectRatios || ['16:9', '9:16', '1:1', '4:3', '3:4'],
    durations: () => shape?.durations || [],
    takesStartImage: () => kind === 'video' && endpointTakesImage(choice.endpoint, choice.modelId),
    generate: async (row, onProgress) => {
      const { generateWithEndpoint } = await import('./endpointGenerate.ts');
      return generateWithEndpoint(choice.id, kind, {
        prompt: row.prompt,
        aspectRatio: pickAspect(shape?.aspectRatios || ['16:9', '9:16', '1:1', '4:3', '3:4'], row.aspectRatio),
        ...(shape ? { durationSeconds: nearest(shape.durations, row.seconds) } : {}),
        ...(row.startImage && endpointTakesImage(choice.endpoint, choice.modelId) ? { imageBase64: row.startImage.base64, imageMimeType: row.startImage.mimeType } : {}),
      }, { onProgress });
    },
  };
};

/** The built-in routes plus every image and video model of the user's own endpoints (read each time, so a new one shows without a restart). */
export const allBulkRoutes = (): BulkRoute[] => [
  ...BULK_ROUTES,
  ...(['video', 'image'] as const).flatMap((kind) => listEndpointChoices(kind).map((choice) => endpointRoute(choice, kind))),
];

export const getBulkRoute = (id: string): BulkRoute | undefined => allBulkRoutes().find((route) => route.id === id);
export const routesFor = (kind: BulkKind) => allBulkRoutes().filter((route) => route.kind === kind);

/** Accepts a route id, a bare catalog model id ("wan-3.0-fal") or a label, as found in an imported file. */
export const resolveBulkRouteId = (value: string | undefined, kind: BulkKind): string | undefined => {
  const text = String(value || '').trim();
  if (!text) return undefined;
  const lower = text.toLowerCase();
  const match = allBulkRoutes().find((route) => route.kind === kind && (route.id.toLowerCase() === lower || route.id.toLowerCase() === `fal:${lower}` || route.label.toLowerCase() === lower));
  return match?.id;
};

/** Imported rows name a model the way people write it; keep the ones that match a route of the row's kind. */
export const normalizeImportedRoutes = <T extends { route?: string; kind?: BulkKind }>(prompts: T[], defaultKind: BulkKind): T[] =>
  prompts.map((entry) => ({ ...entry, route: resolveBulkRouteId(entry.route, entry.kind ?? defaultKind) }));
