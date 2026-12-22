/** Lyrics: reading them, giving every line its time, and the caption clips for the timeline. Works for every script; the words are never changed. */
import { alignTextToTimedWords, buildCueGroups, estimateWordTimings, scriptTokens, type TimedWord } from '../services/voiceTiming.ts';
import type { TimelineClip } from '../types';
import type { SongSection } from './songSections.ts';

export type LyricTiming = 'file' | 'heard' | 'estimated' | 'hand';
export type LyricLine = { id: string; text: string; /** The heading it stands under, such as Chorus. */ part?: string; from: number; to: number; how: LyricTiming; words: TimedWord[] };
export const TIMING_TEXT: Record<LyricTiming, string> = { file: 'Times from the lyrics', heard: 'Times from the sung words', estimated: 'Times are a guess', hand: 'Set by hand' };

const STAMP = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;
const HEADING = /^(?:\[([^\]\d][^\]]*)\]|\(((?:verse|chorus|bridge|intro|outro|hook|pre-?chorus|refrain|मुखड़ा|अंतरा|મુખડો|અંતરો)[^)]*)\)|((?:verse|chorus|bridge|intro|outro|hook|pre-?chorus|refrain|मुखड़ा|अंतरा|મુખડો|અંતરો)(?:\s*\d+)?)\s*:?)$/iu;

export type RawLine = { text: string; part?: string; at?: number };
/** Plain lyrics, lyrics with headings such as [Chorus], or an LRC file with times such as [00:12.30]. */
export const readLyrics = (text: string): RawLine[] => {
  const out: RawLine[] = [];
  let part: string | undefined;
  for (const raw of String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const stamps = [...raw.matchAll(STAMP)].map((match) => Number(match[1]) * 60 + Number(match[2].replace(':', '.')));
    const line = raw.replace(STAMP, '').replace(/<\d+:\d+[.:]?\d*>/g, '').replace(/\s+/g, ' ').trim();
    if (!line) continue;
    const heading = HEADING.exec(line);
    // [ar: name], [ti: title] and the like in an LRC file are about the song, not in it.
    if (heading) { if (!/^(ar|ti|al|by|au|length|offset|re|ve|la)\s*:/i.test(heading[1] ?? '')) part = (heading[1] ?? heading[2] ?? heading[3]).trim(); continue; }
    if (!scriptTokens(line).length) continue;
    if (stamps.length) for (const at of stamps) out.push({ text: line, at, ...(part ? { part } : {}) });
    else out.push({ text: line, ...(part ? { part } : {}) });
  }
  return out.some((line) => line.at !== undefined) ? out.filter((line) => line.at !== undefined).sort((a, b) => a.at! - b.at!) : out;
};

const LONGEST_LINE = 8;
const round = (value: number) => Math.round(value * 1000) / 1000;
const spreadWords = (text: string, from: number, to: number): TimedWord[] => estimateWordTimings(text, Math.max(0.1, to - from)).map((word) => ({ ...word, start: round(from + word.start), end: round(from + word.end) }));
const make = (line: RawLine, i: number, from: number, to: number, how: LyricTiming, words?: TimedWord[]): LyricLine => ({ id: `line-${i + 1}`, text: line.text, ...(line.part ? { part: line.part } : {}), from: round(from), to: round(to), how, words: words ?? spreadWords(line.text, from, to) });

/** Times that stand in the lyrics (LRC). Null when there are none. */
export const linesFromFile = (lines: RawLine[], seconds: number): LyricLine[] | null => {
  if (!lines.length || lines[0].at === undefined) return null;
  return lines.filter((line) => line.at! < seconds).map((line, i, all) => make(line, i, line.at!, Math.min(line.at! + LONGEST_LINE, all[i + 1]?.at ?? seconds, seconds), 'file'));
};

/** A free guess: the lines lie over the part of the song that is not a quiet start or end, long lines longer than short ones. */
export const guessLines = (lines: RawLine[], sections: SongSection[], seconds: number): LyricLine[] => {
  if (!lines.length) return [];
  const sung = sections.length > 2 ? sections.filter((section) => section.name !== 'Start' && section.name !== 'End') : sections;
  const from = sung[0]?.from ?? 0;
  const to = sung[sung.length - 1]?.to ?? seconds;
  const weights = lines.map((line) => 4 + scriptTokens(line.text).reduce((sum, token) => sum + (token.norm.match(/[\p{L}\p{N}]/gu) ?? []).length, 0));
  const total = weights.reduce((sum, value) => sum + value, 0);
  let at = from;
  return lines.map((line, i) => {
    const length = ((to - from) * weights[i]) / total;
    const entry = make(line, i, at, at + Math.min(LONGEST_LINE, length * 0.95), 'estimated');
    at += length;
    return entry;
  });
};

/** The written lyrics laid on the words a transcription heard. Without written lyrics the heard words become the lines. */
export const linesFromHeard = (lines: RawLine[], heard: TimedWord[], seconds: number): { lines: LyricLine[]; matched: number; total: number } => {
  if (!lines.length) {
    const groups = buildCueGroups(heard, { maxChars: 38, maxSeconds: 6 });
    return { lines: groups.map(({ cue, words }, i) => make({ text: cue.text }, i, cue.start, Math.min(seconds, cue.end + 0.2), 'heard', words)), matched: heard.length, total: heard.length };
  }
  const result = alignTextToTimedWords(lines.map((line) => line.text).join('\n'), heard);
  let next = 0;
  const placed = lines.map((line) => { const count = scriptTokens(line.text).length; const words = result.words.slice(next, next + count); next += count; return words; });
  return {
    matched: result.matched, total: result.total,
    lines: lines.map((line, i) => {
      const words = placed[i];
      const from = words[0]?.start ?? 0;
      const following = placed[i + 1]?.[0]?.start ?? seconds;
      const to = Math.max(from + 0.3, Math.min(from + LONGEST_LINE, following, (words[words.length - 1]?.end ?? from) + 0.4));
      return make(line, i, from, to, result.estimated ? 'estimated' : 'heard', words.map((word) => ({ ...word, end: Math.min(word.end, to) })));
    }),
  };
};

/** A line gets a new time by hand; its words move along. */
export const setLineTime = (lines: LyricLine[], id: string, change: { from?: number; to?: number }): LyricLine[] => lines.map((line) => {
  if (line.id !== id) return line;
  const from = Math.max(0, change.from ?? line.from);
  const to = Math.max(from + 0.2, change.to ?? (change.from !== undefined ? from + (line.to - line.from) : line.to));
  return { ...line, from: round(from), to: round(to), how: 'hand', words: spreadWords(line.text, from, to) };
});

/** Tapping along: the line begins now, and the line before it ends here when it is still running. */
export const tapLine = (lines: LyricLine[], id: string, at: number): LyricLine[] => {
  const i = lines.findIndex((line) => line.id === id);
  const next = setLineTime(lines, id, { from: at });
  return i > 0 && lines[i - 1].to > at && lines[i - 1].from < at - 0.2 ? setLineTime(next, lines[i - 1].id, { to: at }) : next;
};

export const linesIn = (lines: LyricLine[], from: number, to: number): LyricLine[] => lines.filter((line) => { const middle = (line.from + Math.min(line.to, line.from + 2)) / 2; return middle >= from && middle < to; });

/** The caption clips: the same kind the Subtitles panel makes, so they can be edited there and take a caption look in Export. */
export const lyricClips = (lines: LyricLine[], place: { at: number; trackId: string; mediaId: string; songClipId: string; fps: number; makeId: () => string }): TimelineClip[] => {
  const groupId = `lyrics-${place.makeId()}`;
  const snap = (time: number) => Math.round(time * place.fps) / place.fps;
  const sorted = [...lines].filter((line) => line.text.trim()).sort((a, b) => a.from - b.from);
  return sorted.flatMap((line, i): TimelineClip[] => {
    const start = snap(line.from);
    const end = snap(Math.min(line.to, sorted[i + 1]?.from ?? Infinity));
    if (end - start < 2 / place.fps) return [];
    return [{
      id: place.makeId(), mediaId: place.mediaId, trackId: place.trackId, start: place.at + start, end: place.at + end, duration: end - start, speed: 1, sourceIn: 0, sourceOut: end - start, effect: null,
      textConfig: { content: line.text, font: 'Arial', size: 48, color: '#F8FAFC', position: 'bottom-center', autoContrast: true, motionPreset: null, background: { enabled: true, color: '#020617', opacity: 0.6, paddingX: 20, paddingY: 10, radius: 18, style: 'plate' } },
      subtitleSegment: { groupId, sourceClipId: place.songClipId, segmentIndex: i, startOffset: start, endOffset: end, words: line.words },
    } as TimelineClip];
  });
};
