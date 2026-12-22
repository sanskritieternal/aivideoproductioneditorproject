/** The saved work of AI Clipping: what is kept, and what is kept of it when it is read back. The store that writes the file is electron/clipping-drafts.js. */
import { normalizeCaptionOverrides } from '../captionStyles/captionStyles.ts';
import { CLIP_MAX_SECONDS, CLIP_MIN_SECONDS, DEFAULT_CLIP_SETTINGS, MAX_CLIP_COUNT, clamp, isClipShape, type ClipSettings, type ClipWord, type CropPoint, type VideoClip } from './clipTypes.ts';
import { planParts } from './transcriptParts.ts';
import type { ProposedMoment } from './moments.ts';

export type ClipSource = { path: string; name: string; size: number; duration: number; width: number; height: number; fps: number };

export type ClippingDraft = {
  version: 1;
  id: string;
  savedAt: number;
  source: ClipSource;
  settings: ClipSettings;
  /** The words of each part, on the part's own time. A part that is not done is null, so a stopped run goes on where it was. */
  parts: Array<ClipWord[] | null>;
  /** Parts whose word times were spread over the part, because the service gave none that could be used. */
  estimatedParts: number[];
  /** What heard the words, for the note on the page. */
  heardBy: string;
  languages: string[];
  /** Null: the cut finder has not run. */
  cuts: number[] | null;
  /** The text model's answers, one list for each window of the transcript. */
  proposals: Array<ProposedMoment[] | null>;
  /** What was asked for when those answers were given (see askKey). Other wishes need new answers. */
  proposalsFor: string;
  clips: VideoClip[];
};

export type ClippingSummary = { id: string; name: string; path: string; size: number; savedAt: number; duration: number; clips: number };
export const CLIPPING_LIMITS = { maxDrafts: 30, maxBytes: 30 * 1024 * 1024 };

export const isSafeClippingId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/.test(id);

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const num = (value: unknown, fallback = 0): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const text = (value: unknown, most: number): string => (typeof value === 'string' ? value.slice(0, most) : '');

export const cleanSettings = (raw: unknown): ClipSettings => {
  const given = (raw && typeof raw === 'object' ? raw : {}) as Partial<ClipSettings>;
  const minSeconds = Math.round(clamp(num(given.minSeconds, CLIP_MIN_SECONDS), CLIP_MIN_SECONDS, CLIP_MAX_SECONDS - 5));
  return {
    wish: text(given.wish, 1000),
    shape: isClipShape(given.shape) ? given.shape : DEFAULT_CLIP_SETTINGS.shape,
    count: Math.round(clamp(num(given.count, DEFAULT_CLIP_SETTINGS.count), 1, MAX_CLIP_COUNT)),
    minSeconds,
    maxSeconds: Math.round(clamp(num(given.maxSeconds, CLIP_MAX_SECONDS), minSeconds + 5, CLIP_MAX_SECONDS)),
    timesOnly: given.timesOnly === true,
    captionStyleId: text(given.captionStyleId, 60) || DEFAULT_CLIP_SETTINGS.captionStyleId,
    captionOverrides: normalizeCaptionOverrides(given.captionOverrides),
  };
};

const cleanWords = (raw: unknown): ClipWord[] | null => (Array.isArray(raw)
  ? raw.filter((word) => word && typeof word.text === 'string' && Number.isFinite(word.start) && Number.isFinite(word.end) && word.end >= word.start)
    .map((word) => ({ text: word.text, start: word.start, end: word.end, ...(typeof word.speakerId === 'string' ? { speakerId: word.speakerId } : {}) }))
  : null);

const cleanMoment = (moment: Partial<ProposedMoment>): ProposedMoment => ({ start: num(moment.start, NaN), end: num(moment.end, NaN), opening: text(moment.opening, 200), closing: text(moment.closing, 200), score: num(moment.score, 50), title: text(moment.title, 90), reason: text(moment.reason, 300) });

const cleanCrop = (raw: unknown): CropPoint[] => list(raw).map((point) => point as CropPoint)
  .filter((point) => point && [point.time, point.x, point.y].every(Number.isFinite))
  .map((point) => ({ time: point.time, x: clamp(point.x, 0, 1), y: clamp(point.y, 0, 1), source: point.source === 'suggested' || point.source === 'tracker' ? point.source : 'manual' }));

const cleanClip = (raw: unknown): VideoClip | null => {
  const clip = (raw ?? {}) as VideoClip;
  if (![clip.first, clip.last].every(Number.isInteger) || ![clip.start, clip.end].every(Number.isFinite) || clip.first < 0 || clip.last < clip.first || clip.end <= clip.start || !text(clip.id, 80)) return null;
  return {
    id: text(clip.id, 80), first: clip.first, last: clip.last, start: clip.start, end: clip.end, score: clamp(num(clip.score, 50), 0, 100), title: text(clip.title, 200), reason: text(clip.reason, 600),
    status: clip.status === 'approved' || clip.status === 'rejected' ? clip.status : 'new', captions: clip.captions !== false, crop: cleanCrop(clip.crop), origin: clip.origin === 'search' ? 'search' : 'model',
    ...(clip.edited ? { edited: true } : {}),
    ...(clip.exported && typeof clip.exported.path === 'string' && typeof clip.exported.key === 'string' ? { exported: { path: clip.exported.path, seconds: num(clip.exported.seconds), key: clip.exported.key } } : {}),
  };
};

/** A draft read back from disk (or sent by the page), or null when it is not one. Anything odd inside it is left out. */
export const cleanDraft = (raw: unknown): ClippingDraft | null => {
  const given = (raw ?? {}) as Partial<ClippingDraft>;
  const source = given.source;
  if (given.version !== 1 || !isSafeClippingId(given.id) || !source || typeof source.path !== 'string' || !source.path || !(num(source.duration) > 0)) return null;
  const parts = planParts(source.duration).map((part) => cleanWords(list(given.parts)[part.index]));
  const all = parts.reduce((sum, part) => sum + (part?.length ?? 0), 0);
  return {
    version: 1, id: given.id, savedAt: num(given.savedAt),
    source: { path: source.path, name: text(source.name, 300) || 'video', size: num(source.size), duration: source.duration, width: num(source.width), height: num(source.height), fps: num(source.fps) },
    settings: cleanSettings(given.settings), parts,
    estimatedParts: list(given.estimatedParts).filter((value): value is number => Number.isInteger(value)),
    heardBy: text(given.heardBy, 120), languages: list(given.languages).filter((value): value is string => typeof value === 'string').slice(0, 10),
    cuts: Array.isArray(given.cuts) ? given.cuts.filter((cut) => Number.isFinite(cut)) : null,
    proposals: list(given.proposals).slice(0, 60).map((entry) => (Array.isArray(entry) ? entry.filter((moment) => moment && typeof moment === 'object').map(cleanMoment) : null)),
    proposalsFor: text(given.proposalsFor, 2000),
    // A clip that points at words that are not there cannot be drawn.
    clips: list(given.clips).map(cleanClip).filter((clip): clip is VideoClip => Boolean(clip) && clip!.last < all).slice(0, 200),
  };
};

export const summariseClipping = (draft: ClippingDraft): ClippingSummary => ({ id: draft.id, name: draft.source.name, path: draft.source.path, size: draft.source.size, savedAt: draft.savedAt, duration: draft.source.duration, clips: draft.clips.filter((clip) => clip.status !== 'rejected').length });

const cell = (value: string): string => { const safe = /^[=+\-@]/.test(value) ? `'${value}` : value; return `"${safe.replace(/"/g, '""')}"`; };
const stamp = (seconds: number): string => { const ms = Math.round(seconds * 1000); const p = (value: number, size = 2) => String(value).padStart(size, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}.${p(ms % 1000, 3)}`; };

/** The times of the clips as a table, for another editor. */
export const clipsToCsv = (clips: VideoClip[]): string => ['start,end,seconds,score,title,reason', ...clips.map((clip) => [stamp(clip.start), stamp(clip.end), (clip.end - clip.start).toFixed(1), String(clip.score), cell(clip.title), cell(clip.reason)].join(','))].join('\r\n');
export const clipsToText = (clips: VideoClip[]): string => clips.map((clip) => `${stamp(clip.start)} - ${stamp(clip.end)}  ${clip.title}`).join('\n');
