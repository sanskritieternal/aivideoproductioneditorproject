/**
 * The sound of a file in the Media Bin, for work on this computer: a part of it for the transcription service, or its samples for the sound
 * match of the multicam. The desktop app reads a video straight from disk in parts; a file it cannot reach that way is decoded in the page.
 */
import type { MediaItem } from '../types';
import { encodeWav } from '../workspaces/sound-pro/engine/wav.ts';
import { getSoundRuntime, sourceCache } from '../workspaces/sound-pro/engine/runtime.ts';

export type SoundFile = { base64: string; mimeType: string };
export type Samples = { channels: Float32Array[]; sampleRate: number };

const SPEECH_RATE = 16000;
/** The page holds a decoded file whole. Above this it could run out of memory. */
export const LONGEST_IN_PAGE_SECONDS = 45 * 60;
const VIDEO_FILE = /\.(mp4|m4v|mov|mkv|webm|avi|mts|m2ts|ts|mpg|mpeg|wmv|flv|3gp|ogv|mxf)$/i;

export const localPathOf = (url: string | undefined): string | null => {
  if (!url || !/^file:\/\//i.test(url)) return null;
  try {
    const pathname = decodeURIComponent(new URL(url).pathname);
    return /^\/[a-zA-Z]:\//.test(pathname) ? pathname.slice(1) : pathname;
  } catch { return null; }
};
/** The original file when the clip on the page is a smaller copy. */
export const originalUrl = (media: MediaItem): string => (media.proxyPreview && media.sourceUrl ? media.sourceUrl : media.url);

type Bridge = { audioPart: (part: { filePath: string; start: number; seconds: number }) => Promise<{ ok: boolean; base64?: string; mimeType?: string; error?: string }> };
const bridge = (): Bridge | null => (globalThis as { window?: { electron?: { clipping?: Bridge } } }).window?.electron?.clipping ?? null;

/** One channel at a lower rate: the mean of the samples that fall together, which is enough for speech and for loudness. */
export const toMono = (source: Samples, from: number, seconds: number, rate = SPEECH_RATE): Float32Array => {
  const step = source.sampleRate / rate;
  const begin = Math.max(0, from * source.sampleRate);
  const length = source.channels[0]?.length ?? 0;
  const count = Math.max(0, Math.floor(Math.min(seconds * rate, (length - begin) / step)));
  const out = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = Math.floor(begin + i * step);
    const b = Math.max(a + 1, Math.floor(begin + (i + 1) * step));
    let sum = 0;
    for (const channel of source.channels) for (let s = a; s < b; s += 1) sum += channel[s] ?? 0;
    out[i] = sum / ((b - a) * source.channels.length);
  }
  return out;
};

export const bytesToBase64 = (bytes: Uint8Array): string => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};
const base64ToBytes = (text: string): Uint8Array => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

export const decodeInPage = async (media: MediaItem): Promise<Samples> => {
  if ((media.duration ?? 0) > LONGEST_IN_PAGE_SECONDS) throw new Error(`"${media.name}" is longer than ${LONGEST_IN_PAGE_SECONDS / 60} minutes. That is too much sound to open at once here.`);
  await sourceCache.ensure([media]);
  const source = sourceCache.get(media.id);
  if (!source?.channels.length || !source.channels[0].length) throw new Error(`No sound was found in "${media.name}".`);
  return source;
};

/** A part of the sound as a small one-channel file. */
export const soundPart = async (media: MediaItem, start: number, seconds: number): Promise<SoundFile> => {
  const path = localPathOf(originalUrl(media));
  const desktop = bridge();
  if (desktop && path && media.type === 'video' && VIDEO_FILE.test(path)) {
    const answer = await desktop.audioPart({ filePath: path, start, seconds });
    if (!answer.ok || !answer.base64) throw new Error(answer.error || `The sound of "${media.name}" could not be read.`);
    return { base64: answer.base64, mimeType: answer.mimeType || 'audio/flac' };
  }
  const mono = toMono(await decodeInPage(media), start, seconds);
  if (!mono.length) throw new Error(`"${media.name}" has no sound at that place.`);
  return { base64: bytesToBase64(encodeWav([mono], SPEECH_RATE, 'pcm16')), mimeType: 'audio/wav' };
};

/** The whole sound, a part at a time, so a long camera file never lies in memory whole. `take` gets each part in order. */
export const eachSoundPart = async (media: MediaItem, seconds: number, take: (samples: Samples, start: number) => void, partSeconds = 300): Promise<void> => {
  const path = localPathOf(originalUrl(media));
  if (!(bridge() && path && media.type === 'video' && VIDEO_FILE.test(path))) { take(await decodeInPage(media), 0); return; }
  for (let start = 0; start < seconds - 0.05; start += partSeconds) {
    const file = await soundPart(media, start, Math.min(partSeconds, seconds - start));
    const url = URL.createObjectURL(new Blob([base64ToBytes(file.base64) as BlobPart], { type: file.mimeType }));
    try {
      const samples = await getSoundRuntime().decode({ id: `${media.id}-part`, type: 'audio', url });
      if (!samples) throw new Error(`The sound of "${media.name}" could not be read.`);
      take(samples, start);
    } finally { URL.revokeObjectURL(url); }
  }
};
