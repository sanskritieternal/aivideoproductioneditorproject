/**
 * One table of the output sizes each video engine really accepts (plan 54, APP-506).
 *
 * The picker on Create Videos shows the whole ladder (480p to 2160p). An engine can only
 * do some of the rungs, so `fitResolution` returns the nearest rung the engine accepts and
 * says so, and `api` is the exact string the provider wants ("2k", "768P" and so on).
 * An engine that is not in the table has a fixed size and gets no choice.
 *
 * Sources: the option types in services/falAiService.ts, services/replicateService.ts and
 * services/xaiService.ts, and the `resolutions` of each entry in services/falVideoCatalog.ts.
 * Change a provider's list here and nowhere else.
 */
import { getFalVideoCatalogEntry } from '../services/falVideoCatalog.ts';

import { VIDEO_RESOLUTION_LADDER, isVideoResolution, type VideoResolution } from './videoResolutionLadder.ts';
export { VIDEO_RESOLUTION_LADDER, isVideoResolution, type VideoResolution };

/** Pixel height of each rung. 1440p is QHD, 2160p is 4K UHD. */
const HEIGHT: Record<VideoResolution, number> = { '480p': 480, '720p': 720, '1080p': 1080, '1440p': 1440, '2160p': 2160 };

export const VIDEO_RESOLUTION_LABELS: Record<VideoResolution, string> = {
  '480p': '480p (SD)',
  '720p': '720p (HD)',
  '1080p': '1080p (Full HD)',
  '1440p': '1440p (QHD)',
  '2160p': '2160p (4K UHD)',
};

export type VideoResolutionSpec = {
  options: VideoResolution[];
  default: VideoResolution;
  /** The provider's own spelling when it is not the rung name. */
  api?: Partial<Record<VideoResolution, string>>;
};

const LTX_API: VideoResolutionSpec['api'] = { '1440p': '2k', '2160p': '4k' };

const SPECS: Record<string, VideoResolutionSpec> = {
  'grok-video': { options: ['480p', '720p'], default: '720p' },
  'grok-imagine-i2v-fal': { options: ['480p', '720p'], default: '720p' },
  'aurora-fal': { options: ['480p', '720p'], default: '720p' },
  'h3-lipsync-fal': { options: ['480p', '720p', '1080p', '1440p'], default: '720p', api: { '480p': '480P', '720p': '768P', '1440p': '2K' } },
  'seedance-2-fal': { options: ['480p', '720p'], default: '720p' },
  'seedance-2-omni-fal': { options: ['480p', '720p'], default: '720p' },
  'seedance-25-t2v-fal': { options: ['480p', '720p', '1080p'], default: '720p' },
  'seedance-25-i2v-fal': { options: ['480p', '720p', '1080p'], default: '720p' },
  'seedance-25-ref-fal': { options: ['480p', '720p', '1080p'], default: '720p' },
  // MiniMax H3: 480P and 768P are native, 2K and 4K upscale a 768P base (see falAiService).
  'minimax-h3-reference-fal': { options: ['480p', '720p', '1440p', '2160p'], default: '720p', api: { '480p': '480P', '720p': '768P', '1440p': '2K', '2160p': '4K' } },
  'wan-v27-t2v-fal': { options: ['720p', '1080p'], default: '1080p' },
  'wan-v27-i2v-fal': { options: ['720p', '1080p'], default: '1080p' },
  'happy-horse-t2v-fal': { options: ['720p', '1080p'], default: '1080p' },
  'happy-horse-i2v-fal': { options: ['720p', '1080p'], default: '1080p' },
  'flux-3-t2v-fal': { options: ['720p', '1080p', '1440p', '2160p'], default: '1080p' },
  'flux-3-i2v-fal': { options: ['720p', '1080p', '1440p', '2160p'], default: '1080p' },
  'pixverse-c1-ref-fal': { options: ['720p', '1080p'], default: '720p' },
  // Veo 3.1 and Veo 3.1 Fast through Replicate take 720p or 1080p. The app has always asked for 720p, so that stays the default.
  veo: { options: ['720p', '1080p'], default: '720p' },
  'gemini-omni': { options: ['720p', '1080p'], default: '720p' },
  'veo-fast': { options: ['720p', '1080p'], default: '720p' },
  ltx: { options: ['1080p', '1440p', '2160p'], default: '1080p', api: LTX_API },
  'ltx-23-fast': { options: ['1080p', '1440p', '2160p'], default: '1080p', api: LTX_API },
  'ltx-23-pro': { options: ['1080p', '1440p', '2160p'], default: '1080p', api: LTX_API },
  // Lightricks audio-to-video has no size field (audio, image, prompt, guidance_scale only), so it has no spec.
  'p-video': { options: ['720p', '1080p'], default: '720p' },
};

/** Where a provider spelling lands on the ladder: "2K" is 1440p, "4K" is 2160p, "768P" is 720p, "540p" is 480p. */
export const providerResolutionToRung = (value: string): VideoResolution | null => {
  const text = value.trim().toLowerCase();
  if (text === '2k') return '1440p';
  if (text === '4k') return '2160p';
  const match = /^(\d{3,4})p$/.exec(text);
  if (!match) return null;
  return nearestRung(Number(match[1]), [...VIDEO_RESOLUTION_LADDER]);
};

const nearestRung = (height: number, rungs: VideoResolution[]): VideoResolution => {
  let best = rungs[0];
  for (const rung of rungs) {
    const distance = Math.abs(HEIGHT[rung] - height);
    const bestDistance = Math.abs(HEIGHT[best] - height);
    // A tie goes to the lower (cheaper) rung.
    if (distance < bestDistance || (distance === bestDistance && HEIGHT[rung] < HEIGHT[best])) best = rung;
  }
  return best;
};

/** Spec for a model of the shared FAL video catalog, from the sizes its entry lists. */
const catalogSpec = (modelId: string): VideoResolutionSpec | null => {
  const entry = getFalVideoCatalogEntry(modelId);
  if (!entry?.resolutions?.length) return null;
  const api: Partial<Record<VideoResolution, string>> = {};
  for (const raw of entry.resolutions) {
    const rung = providerResolutionToRung(raw);
    if (rung && !api[rung]) api[rung] = raw;
  }
  const options = VIDEO_RESOLUTION_LADDER.filter((rung) => api[rung]);
  if (options.length === 0) return null;
  const fallbackRaw = entry.defaultResolution || entry.resolutions[0];
  const defaultRung = providerResolutionToRung(fallbackRaw);
  return { options, default: defaultRung && api[defaultRung] ? defaultRung : options[0], api };
};

/** The sizes an engine accepts, or null when its size is fixed and the app has no say. */
export const getVideoResolutionSpec = (modelId: string): VideoResolutionSpec | null => SPECS[modelId] || catalogSpec(modelId);

export type FittedResolution = {
  /** The rung that will be requested. */
  resolution: VideoResolution;
  /** The exact string for the provider. */
  api: string;
  /** True when the wanted rung was replaced by another one. */
  changed: boolean;
  /** Plain-language note when `changed`. */
  note?: string;
};

/** The rung to request: the wanted one when the engine has it, else the nearest (ties go lower). `null` wanted means the engine's own default. */
export const fitResolution = (spec: VideoResolutionSpec, wanted: VideoResolution | null): FittedResolution => {
  const apiFor = (rung: VideoResolution) => spec.api?.[rung] || rung;
  if (!wanted) return { resolution: spec.default, api: apiFor(spec.default), changed: false };
  if (spec.options.includes(wanted)) return { resolution: wanted, api: apiFor(wanted), changed: false };
  const rung = nearestRung(HEIGHT[wanted], spec.options);
  return { resolution: rung, api: apiFor(rung), changed: true, note: `This engine cannot make ${wanted}; it will use ${rung}.` };
};

/**
 * VEO Studio's online API takes `quality` 720p or 1080p. Only Veo 3.1 Lite has 1080p (and only on a plan that allows it);
 * Omni 10 is 720p only, so it has no choice. `savedQuality` is the quality kept on the endpoint: it is the default.
 */
export const veoStudioOnlineResolutionSpec = (model: string | undefined, savedQuality?: string): VideoResolutionSpec | null =>
  model === 'veo-3.1-lite' ? { options: ['720p', '1080p'], default: savedQuality === '1080p' ? '1080p' : '720p' } : null;

/** VEO Studio's local API Engine (the desktop app): quality 720 or 1080, kept in Settings as the default (1080 when unset). */
export const veoStudioEngineResolutionSpec = (savedQuality?: string): VideoResolutionSpec => ({ options: ['720p', '1080p'], default: savedQuality === '720' ? '720p' : '1080p' });


/**
 * The size wanted for a shot: its own choice, else the project's, else null (each engine's own default).
 * A value in an old or hand-edited project that is not on the ladder is ignored, not passed on.
 */
export const resolveWantedResolution = (shot?: { videoResolution?: unknown } | null, project?: { videoResolution?: unknown } | null): VideoResolution | null =>
  (isVideoResolution(shot?.videoResolution) ? shot!.videoResolution : null) ?? (isVideoResolution(project?.videoResolution) ? project!.videoResolution : null);

/** The whole ladder as list entries for a picker: a rung the engine cannot make says what it will use instead ("2160p (uses 1080p)"). */
export const resolutionChoices = (spec: VideoResolutionSpec): Array<{ rung: VideoResolution; label: string; supported: boolean }> =>
  VIDEO_RESOLUTION_LADDER.map((rung) => {
    const fit = fitResolution(spec, rung);
    return { rung, supported: !fit.changed, label: fit.changed ? `${rung} (uses ${fit.resolution})` : rung };
  });
