/**
 * The words of a clip. What was heard is kept while the editor is open, by file and by the part that was heard, so the pieces that are left after a
 * cut have their words at once and nothing is paid for twice. (The transcription service also keeps its answers between sessions.)
 */
import type { MediaItem, SubtitleWordTiming } from '../types';
import { joinParts, planParts, wordsOfPart } from '../clipping/transcriptParts.ts';
import type { Range } from './cutPlan.ts';

export type Heard = Range & { words: SubtitleWordTiming[]; /** The service gave no usable times, so they are spread evenly: cuts can be a little off. */ estimated: boolean; by: string };
export type HearDeps = {
  sound: (media: MediaItem, start: number, seconds: number) => Promise<{ base64: string; mimeType: string }>;
  transcribe: (audio: { base64: string; mimeType: string; durationSeconds: number }) => Promise<{ transcript: string; words: SubtitleWordTiming[]; modelId: string }>;
  /** Called before each request that can cost money. Throws when the spending limit is reached. */
  spend: () => void;
};

const kept = new Map<string, Heard[]>();
const keyOf = (media: MediaItem): string => `${media.id}|${media.sourceUrl || media.url}`;
const SLACK = 0.1;

/** Words that are here already, without a request. */
export const knownWords = (media: MediaItem, span: Range): Heard | null => {
  if (media.wordTimings?.length && media.type === 'audio') return { from: 0, to: media.duration ?? Infinity, words: media.wordTimings, estimated: false, by: media.wordTimingSource === 'edge' ? 'the voice itself' : 'a transcription of this clip' };
  return (kept.get(keyOf(media)) ?? []).find((entry) => entry.from <= span.from + SLACK && entry.to >= span.to - SLACK) ?? null;
};
export const forgetWords = (): void => kept.clear();

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** Only music or silence in a part is an answer, not a failure. */
const isNoSpeech = (error: unknown): boolean => /no speech was found|returned no spoken words|heard no words/i.test(messageOf(error));

export const hearClip = async (media: MediaItem, span: Range, deps: HearDeps, onStep?: (done: number, total: number) => void): Promise<Heard> => {
  const known = knownWords(media, span);
  if (known) return known;
  const plan = planParts(span.to - span.from);
  const parts: SubtitleWordTiming[][] = [];
  let estimated = false;
  let by = '';
  for (const part of plan) {
    onStep?.(part.index, plan.length);
    const audio = await deps.sound(media, span.from + part.start, part.seconds);
    deps.spend();
    try {
      const answer = await deps.transcribe({ ...audio, durationSeconds: part.seconds });
      const given = wordsOfPart(answer, part.seconds);
      parts.push(given.words);
      estimated ||= given.estimated;
      by = answer.modelId;
    } catch (error) {
      if (!isNoSpeech(error)) throw error;
      parts.push([]);
    }
  }
  const words = joinParts(plan, parts, span.to - span.from).map((word) => ({ ...word, start: word.start + span.from, end: word.end + span.from }));
  if (!words.length) throw new Error('No spoken words were found in this clip.');
  const heard: Heard = { ...span, words, estimated, by };
  kept.set(keyOf(media), [...(kept.get(keyOf(media)) ?? []).filter((entry) => entry.from < span.from || entry.to > span.to), heard]);
  return heard;
};
