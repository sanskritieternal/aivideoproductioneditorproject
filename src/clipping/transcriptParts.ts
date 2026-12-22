/**
 * A long video is transcribed in parts. This file plans the parts, checks the word times a service gave for one part, and joins the parts into one
 * list of words on the time of the whole video. Neighbouring parts share some seconds, so a word at a border is heard whole in at least one of them.
 */
import { estimateWordTimings, normalizeWord } from '../services/voiceTiming.ts';
import { round3, type ClipWord } from './clipTypes.ts';

export const PART_SECONDS = 300;
export const PART_OVERLAP_SECONDS = 8;

export type TranscriptPart = { index: number; start: number; seconds: number };

export const planParts = (duration: number, partSeconds = PART_SECONDS, overlap = PART_OVERLAP_SECONDS): TranscriptPart[] => {
  if (!(duration > 0)) return [];
  const step = partSeconds - overlap;
  const parts: TranscriptPart[] = [];
  for (let start = 0; ; start += step) {
    const left = duration - start;
    // A last part that would add less than the shared seconds is not worth a request: the part before it takes the rest.
    const last = left <= partSeconds + overlap;
    parts.push({ index: parts.length, start: round3(start), seconds: round3(last ? left : partSeconds) });
    if (last) return parts;
  }
};

/** In order, one after the other: no word starts before the one in front has ended, and every word has some length. */
export const tidyWords = (words: ClipWord[], limit = Infinity): ClipWord[] => {
  const sorted = words
    .filter((word) => word && String(word.text || '').trim() && Number.isFinite(word.start) && Number.isFinite(word.end) && word.start < limit)
    .map((word) => ({ ...word, text: String(word.text).trim(), start: Math.max(0, word.start), end: Math.min(limit, Math.max(word.start, word.end)) }))
    .sort((a, b) => a.start - b.start);
  const out: ClipWord[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const word = sorted[i];
    const previous = out[out.length - 1];
    if (previous && word.start < previous.start + 0.02) word.start = previous.start + 0.02;
    if (previous && previous.end > word.start) previous.end = word.start;
    word.end = Math.max(word.end, word.start + 0.02);
    out.push(word);
  }
  return out.map((word) => ({ ...word, start: round3(word.start), end: round3(word.end) }));
};

export type PartWords = { words: ClipWord[]; estimated: boolean };

/** The words of one part on the part's own time. Times that cannot be right (none given, or many past the end of the part) are spread over the part instead, and that is said. */
export const wordsOfPart = (answer: { transcript?: string; words?: ClipWord[] }, seconds: number): PartWords => {
  const given = (answer.words ?? []).filter((word) => word && Number.isFinite(word.start) && Number.isFinite(word.end) && String(word.text || '').trim());
  const outside = given.filter((word) => word.start > seconds + 0.5).length;
  const span = given.length ? Math.max(...given.map((word) => word.end)) - Math.min(...given.map((word) => word.start)) : 0;
  const crowded = given.length > 5 && span / given.length < 0.05;
  if (given.length && outside <= given.length * 0.05 && !crowded) return { words: tidyWords(given, seconds), estimated: false };
  const text = String(answer.transcript || given.map((word) => word.text).join(' ')).trim();
  if (!text) return { words: [], estimated: false };
  return { words: tidyWords(estimateWordTimings(text, seconds, 0), seconds), estimated: true };
};

type Join = { keepLeft: number; keepRight: number };

/** Where to change from the left part to the right one: inside the longest run of words both heard at about the same time, or in the middle of the shared seconds. */
const findJoin = (left: ClipWord[], right: ClipWord[], from: number, to: number): Join => {
  const slack = 1.5;
  const l0 = left.findIndex((word) => word.end > from - slack);
  const rightEnd = right.findIndex((word) => word.start > to + slack);
  const r1 = rightEnd < 0 ? right.length : rightEnd;
  let best = { length: 0, l: 0, r: 0 };
  if (l0 >= 0) {
    for (let l = l0; l < left.length; l += 1) {
      for (let r = 0; r < r1; r += 1) {
        let n = 0;
        while (l + n < left.length && r + n < r1 && normalizeWord(left[l + n].text) && normalizeWord(left[l + n].text) === normalizeWord(right[r + n].text) && Math.abs(left[l + n].start - right[r + n].start) <= slack) n += 1;
        if (n > best.length) best = { length: n, l, r };
      }
    }
  }
  if (best.length >= 2) {
    const half = Math.floor(best.length / 2);
    return { keepLeft: best.l + half, keepRight: best.r + half };
  }
  const middle = (from + to) / 2;
  const keepLeft = left.filter((word) => (word.start + word.end) / 2 < middle).length;
  let keepRight = right.findIndex((word) => (word.start + word.end) / 2 >= middle);
  if (keepRight < 0) keepRight = right.length;
  // The same word on both sides of the middle, a little apart in time, is one word.
  const a = left[keepLeft - 1];
  const b = right[keepRight];
  if (a && b && normalizeWord(a.text) === normalizeWord(b.text) && b.start - a.start < 0.6) keepRight += 1;
  return { keepLeft, keepRight };
};

/** All parts as one list on the time of the video. `parts` holds the words of each part on the part's own time. */
export const joinParts = (plan: TranscriptPart[], parts: Array<ClipWord[] | undefined>, duration = Infinity): ClipWord[] => {
  let joined: ClipWord[] = [];
  let joinedEnd = 0;
  for (const part of plan) {
    const words = (parts[part.index] ?? []).map((word) => ({ ...word, start: word.start + part.start, end: word.end + part.start }));
    if (joined.length && words.length && part.start < joinedEnd) {
      const join = findJoin(joined, words, part.start, joinedEnd);
      joined = [...joined.slice(0, join.keepLeft), ...words.slice(join.keepRight)];
    } else joined = [...joined, ...words];
    joinedEnd = part.start + part.seconds;
  }
  return tidyWords(joined, duration);
};
