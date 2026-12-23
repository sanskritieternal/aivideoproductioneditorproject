/** The shapes of AI Clipping (plan 103, ADD-03). All times are seconds in the original video, so a trim or a new shape never moves a crop point. */
import { encodeFilePath } from '../utils/fileUrl.ts';
import type { SubtitleWordTiming } from '../types.ts';
import type { CaptionStyleOverrides } from '../captionStyles/captionStyleTypes.ts';

export type ClipWord = SubtitleWordTiming;

export type ClipShape = '9:16' | '1:1' | '4:5' | '16:9';
export const CLIP_SHAPES: Record<ClipShape, { width: number; height: number; label: string }> = {
  '9:16': { width: 1080, height: 1920, label: '9:16 tall' },
  '4:5': { width: 1080, height: 1350, label: '4:5 feed' },
  '1:1': { width: 1080, height: 1080, label: '1:1 square' },
  '16:9': { width: 1920, height: 1080, label: '16:9 wide' },
};
export const isClipShape = (value: unknown): value is ClipShape => typeof value === 'string' && Object.prototype.hasOwnProperty.call(CLIP_SHAPES, value);

/** A clip is never shorter or longer than this. */
export const CLIP_MIN_SECONDS = 15;
export const CLIP_MAX_SECONDS = 90;

/**
 * Where the subject is at one moment. `x` and `y` are the middle of the subject as a share of the picture (0 left or top, 1 right or bottom).
 * A face tracker that runs on this computer can fill the same list later with source 'tracker'; nothing else has to change.
 */
export type CropPoint = { time: number; x: number; y: number; source: 'manual' | 'suggested' | 'tracker' };

export type ClipStatus = 'new' | 'approved' | 'rejected';

export type VideoClip = {
  id: string;
  /** First and last word of the clip, as places in the transcript. */
  first: number;
  last: number;
  start: number;
  end: number;
  /** Hook score, 0 to 100. */
  score: number;
  title: string;
  reason: string;
  status: ClipStatus;
  captions: boolean;
  crop: CropPoint[];
  origin: 'model' | 'search';
  /** The user moved an end, so a later run of the cut finder leaves it alone. */
  edited?: boolean;
  exported?: { path: string; seconds: number; key: string };
};

export type ClipSettings = {
  wish: string;
  shape: ClipShape;
  count: number;
  minSeconds: number;
  maxSeconds: number;
  timesOnly: boolean;
  captionStyleId: string;
  captionOverrides: CaptionStyleOverrides;
};

export const DEFAULT_CLIP_SETTINGS: ClipSettings = {
  wish: '', shape: '9:16', count: 8, minSeconds: CLIP_MIN_SECONDS, maxSeconds: CLIP_MAX_SECONDS, timesOnly: false, captionStyleId: 'clean-white', captionOverrides: {},
};
export const MAX_CLIP_COUNT = 20;

export const round3 = (value: number): number => Math.round(value * 1000) / 1000;
export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** 12:04, or 1:02:09 past an hour. */
export const clipClock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds + 1e-6));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${String(m).padStart(2, '0')}:${s}`;
};

/** A file on this computer as an address the page can play. encodeURI leaves # and ? alone, and those would cut the address short. */
export const localFileUrl = (path: string): string =>
  `file:///${encodeFilePath(path.replace(/\\/g, '/').replace(/^\/+/, ''))}`;
