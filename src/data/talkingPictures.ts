/**
 * The video models that make one picture speak from a recording: a picture and a voice go in, and the clip is as long as the voice.
 * Every page that offers them asks here, so a new one needs no search for "aurora" through the app.
 */
export const TALKING_PICTURE_LABELS = {
  'aurora-fal': 'Creatify Aurora',
  'h3-lipsync-fal': 'MiniMax H3 Max Lip Sync',
} as const;

export type TalkingPictureModel = keyof typeof TALKING_PICTURE_LABELS;

export const isTalkingPictureModel = (id: string | null | undefined): id is TalkingPictureModel => Object.hasOwn(TALKING_PICTURE_LABELS, String(id ?? ''));

/** What fal documents for H3 Max Lip Sync (read 2026-12-23). */
export const H3_LIP_SYNC_LIMITS = { minSeconds: 5, maxSeconds: 900, minAspect: 0.4, maxAspect: 2.5 } as const;

export type H3LipSyncResolution = '480P' | '768P' | '1080P' | '2K';

/** The app writes 480p, 720p, 1080p, 1440p; the model takes 480P, 768P, 1080P, 2K. */
export const h3LipSyncResolution = (value?: string): H3LipSyncResolution =>
  ({ '480p': '480P', '1080p': '1080P', '1440p': '2K', '2k': '2K' } as const)[String(value ?? '').toLowerCase() as '480p'] ?? '768P';
