/** What ffmpeg is asked for: the sound of one part of a long video, a finished clip, and a small copy to look at. Pure lists of arguments, so the tests can run them. */
import { applyCaptionOverrides, getCaptionStyle, normalizeCaptionOverrides } from '../captionStyles/captionStyles.ts';
import { assFilter } from '../captionStyles/assFilter.ts';
import { formatCaptions, type AssLook } from '../services/voiceTiming.ts';
import { CLIP_MAX_SECONDS, CLIP_SHAPES, isClipShape, round3, type ClipSettings, type ClipShape, type ClipWord, type CropPoint, type VideoClip } from './clipTypes.ts';
import { cropExpression, shotsInClip } from './cropPath.ts';

/** Mono 16 kHz FLAC: what speech services use inside, without loss and small. `first_pts=0` keeps the silence when the sound of a file starts later than its picture. */
export const audioPartArgs = (filePath: string, start: number, seconds: number, outPath: string): string[] => [
  '-hide_banner', '-loglevel', 'error', '-y', '-ss', String(round3(start)), '-i', filePath, '-t', String(round3(seconds)), '-map', '0:a:0', '-vn', '-sn', '-dn',
  '-af', 'aresample=16000:async=1:first_pts=0', '-ac', '1', '-ar', '16000', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'flac', '-f', 'flac', outPath,
];

/** The words of the clip on the clip's own time. */
export const clipWordsFor = (words: ClipWord[], clip: Pick<VideoClip, 'first' | 'last' | 'start' | 'end'>): ClipWord[] =>
  words.slice(clip.first, clip.last + 1).map((word) => ({ ...word, start: round3(Math.max(0, word.start - clip.start)), end: round3(Math.min(clip.end, word.end) - clip.start) }));

export type ClipJob = {
  start: number;
  end: number;
  shape: ClipShape;
  crop: CropPoint[];
  /** Cuts of the picture inside the clip, in seconds of the original video. */
  cuts: number[];
  /** Null: no captions. Word times are on the clip's own time. */
  captions: { words: ClipWord[]; styleId: string; overrides?: unknown } | null;
};

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** A job as the page sent it, checked: only known values go into the ffmpeg filter. Throws a sentence. */
export const checkClipJob = (raw: unknown, duration = Infinity): ClipJob => {
  const job = (raw ?? {}) as Partial<ClipJob>;
  if (!finite(job.start) || !finite(job.end) || job.start < 0 || job.end <= job.start || job.end > duration + 1) throw new Error('The start and end of this clip are not valid.');
  if (job.end - job.start > CLIP_MAX_SECONDS + 2) throw new Error(`A clip can be at most ${CLIP_MAX_SECONDS} s long.`);
  if (!isClipShape(job.shape)) throw new Error('The shape of this clip is not known.');
  const crop = (Array.isArray(job.crop) ? job.crop : []).filter((point) => point && finite(point.time) && finite(point.x) && finite(point.y)).slice(0, 400)
    .map((point) => ({ time: point.time, x: Math.min(1, Math.max(0, point.x)), y: Math.min(1, Math.max(0, point.y)), source: 'manual' as const }));
  const cuts = (Array.isArray(job.cuts) ? job.cuts : []).filter(finite).slice(0, 2000);
  const words = (Array.isArray(job.captions?.words) ? job.captions.words : []).filter((word) => word && typeof word.text === 'string' && finite(word.start) && finite(word.end) && word.end >= word.start).slice(0, 2000)
    .map((word) => ({ text: word.text, start: word.start, end: word.end }));
  return {
    start: job.start, end: job.end, shape: job.shape, crop, cuts,
    captions: job.captions && words.length ? { words, styleId: String(job.captions.styleId ?? ''), overrides: normalizeCaptionOverrides(job.captions.overrides) } : null,
  };
};

export const clipFilter = (job: ClipJob, captionsFile?: string, fontsDir?: string | null): string => {
  const { width, height } = CLIP_SHAPES[job.shape];
  const shots = shotsInClip(job, job.cuts);
  const place = (axis: 'x' | 'y') => {
    const inSize = axis === 'x' ? 'iw' : 'ih';
    const outSize = axis === 'x' ? 'ow' : 'oh';
    return `max(0,min(${inSize}-${outSize},(${cropExpression(job.crop, shots, job.start, axis)})*${inSize}-${outSize}/2))`;
  };
  return [
    // Square pixels first. The picture is enlarged before it is cropped, so a slow glide moves in small steps.
    'scale=trunc(iw*sar/2)*2:trunc(ih/2)*2', 'setsar=1',
    `scale=${width}:${height}:force_original_aspect_ratio=increase:force_divisible_by=2:flags=bicubic`,
    `crop=${width}:${height}:x='${place('x')}':y='${place('y')}'`,
    captionsFile ? assFilter(captionsFile, fontsDir) : '',
    'format=yuv420p',
  ].filter(Boolean).join(',');
};

export const clipArgs = (filePath: string, job: ClipJob, outPath: string, captionsFile?: string, fontsDir?: string | null): string[] => [
  '-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', '-y', '-ss', String(round3(job.start)), '-i', filePath, '-t', String(round3(job.end - job.start - 0.01)),
  '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn', '-map_metadata', '-1', '-vf', clipFilter(job, captionsFile, fontsDir),
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-af', 'aresample=async=1:first_pts=0', '-movflags', '+faststart', outPath,
];

/** A small copy of the uncropped part, for a file the page itself cannot play. */
export const previewArgs = (filePath: string, start: number, end: number, outPath: string): string[] => [
  '-hide_banner', '-loglevel', 'error', '-y', '-ss', String(round3(start)), '-i', filePath, '-t', String(round3(end - start)), '-map', '0:v:0', '-map', '0:a:0?', '-sn', '-dn',
  '-vf', "scale=w='min(854,iw)':h=-2,format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-c:a', 'aac', '-ac', '2', '-movflags', '+faststart', outPath,
];

export const clipCaptions = (job: ClipJob, options: Pick<AssLook, 'bundledFonts' | 'measureLine'> = {}): string | null => {
  if (!job.captions?.words.length) return null;
  const { width, height } = CLIP_SHAPES[job.shape];
  const style = applyCaptionOverrides(getCaptionStyle(job.captions.styleId), normalizeCaptionOverrides(job.captions.overrides));
  return formatCaptions(job.captions.words, 'ass', { width, height, style, title: 'Clip captions', ...options });
};

/** The seconds that are written, from a line of ffmpeg's -progress output. Null for any other line. */
export const progressSeconds = (line: string): number | null => {
  const match = /^out_time_(?:us|ms)=(\d+)/.exec(line.trim());
  return match ? Number(match[1]) / 1e6 : null;
};

export const jobForClip = (clip: VideoClip, words: ClipWord[], cuts: number[], settings: Pick<ClipSettings, 'shape' | 'captionStyleId' | 'captionOverrides'>): ClipJob => ({
  start: clip.start, end: clip.end, shape: settings.shape,
  crop: clip.crop.filter((point) => point.time >= clip.start - 0.05 && point.time <= clip.end),
  cuts: cuts.filter((cut) => cut > clip.start && cut < clip.end),
  captions: clip.captions ? { words: clipWordsFor(words, clip), styleId: settings.captionStyleId, overrides: settings.captionOverrides } : null,
});

/** Changes when anything changes that the finished file shows, so an old file is not taken for the clip as it is now. */
export const exportKey = (job: ClipJob): string => {
  const text = JSON.stringify(job);
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${text.length.toString(36)}-${hash.toString(36)}`;
};
