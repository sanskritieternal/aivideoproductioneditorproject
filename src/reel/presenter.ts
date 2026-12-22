import { checkAvatarVideoInput, type AvatarVideoInput, type Payload } from '../services/avatarModes.ts';
import { REEL_FORMATS, type ReelFormatId } from './reelTypes.ts';
import type { ReelVoiceTrack } from './reelVoice.ts';

/**
 * Reel Maker phase 4: an optional presenter. The reel's own voice track goes to one of the app's existing talking-avatar modes together
 * with a picture of the presenter; the returned video is laid over the reel as a small picture. The reel's own voice stays the sound.
 * Every call is paid by the second of audio, so the cost is worked out and shown before anything is sent, and a track that is too long
 * is refused before it costs anything.
 */

export type PresenterMode = 'aurora-fal' | 'h3-lipsync-fal' | 'omni-human';

/** Creatify Aurora stops on 3 January 2027, so new reels start with the model that stays. */
export const DEFAULT_PRESENTER_MODE: PresenterMode = 'h3-lipsync-fal';

export type PresenterModeInfo = {
  id: PresenterMode;
  label: string;
  /** Provider price per second of audio, before the app's own 2 % margin (the same figures as the cost table in App.tsx). */
  dollarsPerSecond: number;
  /** A shorter voice is refused by the provider. */
  minSeconds?: number;
  /** Past this many seconds the provider says quality drops: the user is warned. */
  warnAfterSeconds: number;
  /** Past this many seconds the reel is refused for this mode. */
  maxSeconds: number;
  /** Where the limits come from, shown on the screen. */
  limitNote: string;
};

export const PRESENTER_MODES: PresenterModeInfo[] = [
  {
    // 480p, the size this page asks for: $0.05 a second.
    id: 'h3-lipsync-fal', label: 'MiniMax H3 Max Lip Sync (fal)', dollarsPerSecond: 0.05, minSeconds: 5, warnAfterSeconds: 300, maxSeconds: 900,
    limitNote: 'fal documents 5 seconds to 15 minutes of audio. The picture must not be narrower than 2:5 or wider than 5:2.',
  },
  {
    id: 'aurora-fal', label: 'Creatify Aurora (fal)', dollarsPerSecond: 0.14, warnAfterSeconds: 45, maxSeconds: 59,
    limitNote: 'Creatify documents up to about 60 seconds of audio for Aurora. fal may differ: check on a short reel first.',
  },
  {
    id: 'omni-human', label: 'OmniHuman (Replicate)', dollarsPerSecond: 0.16, warnAfterSeconds: 15, maxSeconds: 35,
    limitNote: 'OmniHuman is best up to 15 seconds and gets worse after that; 35 seconds is the most this app sends to it.',
  },
];

export const getPresenterMode = (id: string): PresenterModeInfo => PRESENTER_MODES.find((mode) => mode.id === id) ?? PRESENTER_MODES[0];

/** The app adds this to a provider's price (see withMargin in App.tsx). */
const APP_MARGIN = 1.02;

export const PRESENTER_NOTICE =
  'Use only a picture you have the right to use. Show a real person only with their agreement. An AI presenter is not a real customer or expert: do not present it as one, and label it where the platform asks you to.';

/** Seconds of speech that would be sent: from the start of the track to the end of the last clip (the silent tail is not sent). */
export const presenterAudioSeconds = (track: Pick<ReelVoiceTrack, 'clips'>): number => {
  const last = track.clips[track.clips.length - 1];
  return last ? Math.round((last.offset + last.duration) * 100) / 100 : 0;
};

export type PresenterCost = { seconds: number; dollars: number; label: string };

/** What the call will cost, rounded up to the cent so the figure shown is never below the bill. */
export const presenterCost = (seconds: number, mode: PresenterMode): PresenterCost => {
  const info = getPresenterMode(mode);
  const dollars = Math.max(0, Math.ceil(seconds * info.dollarsPerSecond * APP_MARGIN * 100 - 1e-9)) / 100;
  return { seconds, dollars, label: `about $${dollars.toFixed(2)} for ${Math.round(seconds)} s of presenter video` };
};

export type PresenterCheck = { ok: boolean; seconds: number; cost: PresenterCost; refusal?: string; warning?: string };

/** Checked before anything is sent: a picture, a voice track, and a length the mode accepts. */
export const checkPresenter = (input: { track: Pick<ReelVoiceTrack, 'clips'> | null; hasImage: boolean; mode: PresenterMode }): PresenterCheck => {
  const info = getPresenterMode(input.mode);
  const seconds = input.track ? presenterAudioSeconds(input.track) : 0;
  const cost = presenterCost(seconds, input.mode);
  if (!input.track || !input.track.clips.length) return { ok: false, seconds, cost, refusal: 'Record the voice first: the presenter speaks the reel’s own voice.' };
  if (!input.hasImage) return { ok: false, seconds, cost, refusal: 'Choose a picture of the presenter first.' };
  if (info.minSeconds && seconds < info.minSeconds) {
    return { ok: false, seconds, cost, refusal: `This reel has ${Math.round(seconds)} seconds of speech and ${info.label} needs at least ${info.minSeconds}. Make the script longer, or use another mode.` };
  }
  if (seconds > info.maxSeconds) {
    return { ok: false, seconds, cost, refusal: `This reel has ${Math.round(seconds)} seconds of speech and ${info.label} takes at most ${info.maxSeconds}. Make the script shorter, or use a mode that takes longer.` };
  }
  return { ok: true, seconds, cost, ...(seconds > info.warnAfterSeconds ? { warning: `${info.label} gets less reliable after ${info.warnAfterSeconds} seconds. ${info.limitNote}` } : {}) };
};

export type VoiceSegment = { index: number; offsetSeconds: number; durationSeconds: number };

/** Where each spoken clip sits on the track, so the main process can lay them into one audio file with silence between. */
export const presenterAudioPlan = (track: Pick<ReelVoiceTrack, 'clips'>): { segments: VoiceSegment[]; totalSeconds: number } => ({
  segments: track.clips.map((clip) => ({ index: clip.index, offsetSeconds: clip.offset, durationSeconds: clip.duration })),
  totalSeconds: presenterAudioSeconds(track),
});

export const PRESENTER_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
export const PRESENTER_SIZES = ['small', 'medium', 'large'] as const;
export const PRESENTER_SHAPES = ['circle', 'rounded'] as const;
export type PresenterCorner = (typeof PRESENTER_CORNERS)[number];
export type PresenterSize = (typeof PRESENTER_SIZES)[number];
export type PresenterShape = (typeof PRESENTER_SHAPES)[number];

export type PresenterBox = { x: number; y: number; width: number; height: number; shape: PresenterShape; cornerRadius: number };

const SIZE_FRACTION: Record<PresenterSize, number> = { small: 0.22, medium: 0.3, large: 0.4 };

/**
 * Where the presenter picture sits on a frame. It is square. The margin is 4 % of the frame's short side, and a tall frame keeps the
 * picture out of the bands that Reels, Shorts and TikTok cover with their own buttons and text (top 12 %, bottom 20 %), and above the burned-in captions (bottom 28 %).
 */
export const presenterBox = (format: ReelFormatId, size: PresenterSize, corner: PresenterCorner, shape: PresenterShape = 'circle'): PresenterBox =>
  presenterBoxFor(REEL_FORMATS[format].width, REEL_FORMATS[format].height, size, corner, shape);

/** The same for any frame size (the export may render a smaller frame than the format's own). */
export const presenterBoxFor = (width: number, height: number, size: PresenterSize, corner: PresenterCorner, shape: PresenterShape = 'circle'): PresenterBox => {
  const short = Math.min(width, height);
  const side = Math.round(short * SIZE_FRACTION[size] / 2) * 2;
  const margin = Math.round(short * 0.04);
  const tall = height > width;
  const topInset = margin + (tall ? Math.round(height * 0.12) : 0);
  const bottomInset = margin + (tall ? Math.round(height * 0.28) : 0);
  const left = corner.endsWith('left');
  const top = corner.startsWith('top');
  return {
    x: left ? margin : width - margin - side,
    y: top ? topInset : height - bottomInset - side,
    width: side, height: side, shape,
    cornerRadius: shape === 'circle' ? side / 2 : Math.round(side * 0.12),
  };
};

export type PresenterRequestInput = {
  mode: PresenterMode;
  image: Payload;
  audio: Payload;
  /** The fal models only. 480p is the smaller file; the picture is a small corner of the reel, so 480p is the default. */
  resolution?: '720p' | '480p';
};

/** The request for generateAvatarVideo. Refuses (throws) when the mode's own input check fails, before anything is sent. */
export const buildPresenterRequest = (input: PresenterRequestInput): Omit<AvatarVideoInput, 'onStatus'> => {
  const request: Omit<AvatarVideoInput, 'onStatus'> = {
    mode: input.mode, avatarImage: input.image, audio: input.audio,
    ...(input.mode === 'aurora-fal' ? { settings: { auroraResolution: input.resolution ?? '480p' } } : {}),
    ...(input.mode === 'h3-lipsync-fal' ? { settings: { h3Resolution: input.resolution ?? '480p' } } : {}),
  };
  const problem = checkAvatarVideoInput(request);
  if (problem) throw new Error(problem);
  return request;
};
