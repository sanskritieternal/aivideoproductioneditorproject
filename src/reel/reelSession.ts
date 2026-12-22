import type { MediaItem } from '../types.ts';
import type { VoiceSettings } from '../services/voiceStudio.ts';
import { estimateWordTimings } from '../services/voiceTiming.ts';
import { ownScriptToLines, planLines, splitScriptIntoLines, pickKeyWords } from './linePlanner.ts';
import { buildReelScriptPrompt, parseReelScriptReply } from './scriptPrompt.ts';
import { getReelLanguage, type ReelLanguageId, type ReelLineRole, type ReelScriptLine, type ReelTimedLine } from './reelTypes.ts';
import { layoutVoiceTrack, speakReelLines, type ReelVoiceTrack, type SpeakProgress } from './reelVoice.ts';
import type { ReelAnimation } from './visuals.ts';

/**
 * What the Reel Maker screen does, apart from drawing: write or split the script, speak it, estimate a preview before there is a voice,
 * and package a voiced reel for the main process. Everything the app provides is passed in, so this runs under node's test runner.
 */

export type ReelScriptRequest =
  | { mode: 'topic'; topic: string; language: ReelLanguageId; lengthSec: number; cta?: string; notes?: string }
  | { mode: 'script'; script: string };

/** Topic mode asks the model; own-script mode never does: the text is only cut into lines. */
export const makeScriptLines = async (request: ReelScriptRequest, askText: (prompt: string) => Promise<string>): Promise<ReelScriptLine[]> => {
  if (request.mode === 'script') {
    const lines = ownScriptToLines(request.script);
    if (!lines.length) throw new Error('Write or paste a script first.');
    return lines;
  }
  if (!request.topic.trim()) throw new Error('Say what the reel is about first.');
  const reply = await askText(buildReelScriptPrompt(request));
  const lines = parseReelScriptReply(reply);
  if (!lines.length) throw new Error('The model did not return a script that could be read. Try again.');
  return lines;
};

/** The lines as plain text, one per row, for the script editor. */
export const linesToText = (lines: ReelScriptLine[]): string => lines.map((line) => line.text).join('\n');

/**
 * The editor's text back to lines. A row is a line (a long row is cut at the line-length limit); rows that did not change keep their role
 * and key words, so editing one line does not lose the marks on the others.
 */
export const textToLines = (text: string, previous: ReelScriptLine[] = []): ReelScriptLine[] => {
  const rows = text.split(/\r?\n/).map((row) => row.trim()).filter(Boolean).flatMap((row) => splitScriptIntoLines(row, 9));
  const byText = new Map(previous.map((line) => [line.text, line]));
  return rows.map((row, i) => {
    const kept = byText.get(row);
    if (kept) return { ...kept, role: (i === 0 ? 'hook' : kept.role === 'hook' ? 'body' : kept.role) as ReelLineRole };
    return { text: row, role: (i === 0 ? 'hook' : i === rows.length - 1 && previous[previous.length - 1]?.role === 'cta' ? 'cta' : 'body') as ReelLineRole, keyWords: pickKeyWords(row) };
  });
};

/** A preview before there is a voice: the lines laid over an estimated length. Returns the length too. */
export const estimatePreview = (lines: ReelScriptLine[], language: ReelLanguageId): { lines: ReelTimedLine[]; totalSeconds: number } => {
  const words = lines.reduce((sum, line) => sum + line.text.split(/\s+/).filter(Boolean).length, 0);
  const totalSeconds = Math.max(3, Math.round((words / getReelLanguage(language).wordsPerSecond / 0.8 + 1) * 10) / 10);
  const timed = planLines(lines, { totalSeconds: totalSeconds - 0.7, leadIn: 0.35 });
  return { lines: timed, totalSeconds };
};

/**
 * A voice track with no voice: every line gets a clip of an estimated length and the words are spread over it, laid out exactly as a real recording is.
 * The preview uses it to show where pictures will appear before the voice is recorded; the real times replace it once the voice exists.
 */
export const estimateTrack = (lines: ReelScriptLine[], language: ReelLanguageId): ReelVoiceTrack => {
  const pace = getReelLanguage(language).wordsPerSecond * 0.9;
  return layoutVoiceTrack(lines, lines.map((line) => ({ url: '', duration: Math.max(0.6, line.text.split(/\s+/).filter(Boolean).length / pace) })));
};

/** Speaks every line with the chosen voice. `speak` is the app's speakScripted. */
export const voiceLines = (
  lines: ReelScriptLine[],
  voice: VoiceSettings,
  speak: (text: string, voice: VoiceSettings) => Promise<MediaItem>,
  onProgress?: SpeakProgress,
): Promise<ReelVoiceTrack & { items: MediaItem[] }> => {
  const items: MediaItem[] = [];
  return speakReelLines(lines, async (text, index) => {
    const item = await speak(text, voice);
    items[index] = item;
    return { url: item.url, duration: item.duration ?? estimateWordTimings(text, 2, 0).slice(-1)[0]?.end ?? 2, wordTimings: item.wordTimings, wordTimingSource: item.wordTimingSource };
  }, onProgress).then((track) => ({ ...track, items }));
};

export type RenderPayloadInput = {
  jobId: string;
  track: ReelVoiceTrack;
  look: string;
  rtl: boolean;
  captionStyleId: string | null;
  suggestedName: string;
  /** '9:16' (default), '1:1' or '16:9'. */
  format?: string;
  /** Brand colour #RRGGBB for the looks that use one. */
  brand?: string;
  /** A folder chosen with reel.chooseFolder: the file is saved there under suggestedName, without the save dialog (catalogue batches). */
  outDir?: string;
  music?: { bytes: Uint8Array; mime?: string; level?: number } | null;
  /** The finished presenter video (see presenterFlow.ts) and where it sits on the picture. */
  presenter?: { bytes: Uint8Array; size?: string; corner?: string; shape?: string } | null;
  /** 'synced' (words and visuals on the voice's own times) or 'classic' (fixed layouts). Sent with the visuals; left out, the render is Classic. */
  animation?: ReelAnimation;
  /** Pictures (with their bytes) and word cards, each cued to a line and a word (visuals.ts). */
  visuals?: Array<{ id: string; kind: 'picture' | 'word'; label: string; line: number; word: string; bytes?: Uint8Array }>;
};

/** Fetches the bytes of every voice clip (blob:, data: or file addresses) and packages the job for electron/reel-ipc.js. */
export const buildRenderPayload = async (input: RenderPayloadInput, fetchBytes: (url: string) => Promise<Uint8Array>) => {
  const clipBytes: Uint8Array[] = [];
  for (const clip of input.track.clips) clipBytes.push(await fetchBytes(clip.url));
  const track = { ...input.track, clips: input.track.clips.map((clip) => ({ ...clip, url: '' })) };
  return {
    jobId: input.jobId, track, clipBytes, look: input.look, rtl: input.rtl, captionStyleId: input.captionStyleId,
    suggestedName: input.suggestedName, ...(input.format ? { format: input.format } : {}), ...(input.brand ? { brand: input.brand } : {}), ...(input.outDir ? { outDir: input.outDir } : {}), ...(input.music ? { music: input.music } : {}), ...(input.presenter ? { presenter: input.presenter } : {}),
    ...(input.animation ? { animation: input.animation } : {}), ...(input.visuals && input.visuals.length ? { visuals: input.visuals } : {}),
  };
};

/**
 * What the "Make the video" button says while a single reel is being made. The main process first asks where to save (a native window that can sit
 * behind this one), and only then starts drawing: until the first progress arrives the button must not claim "0%" (seen 2026-12-03 in a packaged
 * test: the button said "Making the video… 0%" for as long as the save window was open, and no video program was running).
 */
export const renderButtonLabel = (started: boolean, fraction: number): string =>
  (started ? `Making the video… ${Math.round(fraction * 100)}%` : 'Choose where to save the video… (a window may be open behind this one)');

/** The finished file as a media item for the project's bin. */
export const reelMediaItem = (path: string, seconds: number, name: string): MediaItem => ({
  id: `reel-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
  name: `${name}.mp4`,
  type: 'video',
  // encodeURI like the rest of the app's local media addresses (projectService.ts): a folder or file name may hold spaces.
  url: encodeURI(`file:///${path.replace(/\\/g, '/').replace(/^\/+/, '')}`),
  source: 'generated',
  generatedBy: 'Reel Maker',
  duration: seconds,
});

/** A name for the file from the topic or the first line. */
export const reelTitle = (topic: string | undefined, lines: ReelScriptLine[]): string => {
  const base = (topic?.trim() || lines[0]?.text || 'Reel').replace(/[^\p{L}\p{M}\p{N} ]+/gu, '').replace(/\s+/g, ' ').trim();
  return (base.split(' ').slice(0, 6).join(' ') || 'Reel').slice(0, 60);
};
