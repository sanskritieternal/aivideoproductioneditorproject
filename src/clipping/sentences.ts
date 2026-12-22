/** The transcript as sentences: the ends a clip may have. Text without full stops is cut at pauses, so it has usable ends too. */
import type { ClipWord } from './clipTypes.ts';

/** `first` and `last` are places in the word list. */
export type Sentence = { first: number; last: number; start: number; end: number; text: string };

const END = /[.!?…।॥。！？۔؟]["'”’)\]»]*$/u;
const COMMA = /[,;:،、，]["'”’)\]»]*$/u;
const NOT_AN_END = /^(mr|mrs|ms|dr|prof|st|sr|jr|vs|etc|no|e\.g|i\.e|u\.s|u\.k|[a-z])\.$/i;
/** A pause this long ends a sentence even without a full stop. */
const LONG_PAUSE = 1.2;
/** Without full stops a run of words is cut into pieces no longer than this. */
export const LONGEST_SENTENCE = 24;

const endsSentence = (word: ClipWord, next: ClipWord | undefined): boolean => {
  if (!next) return true;
  if (next.start - word.end >= LONG_PAUSE) return true;
  if (word.speakerId && next.speakerId && word.speakerId !== next.speakerId) return true;
  if (!END.test(word.text)) return false;
  if (NOT_AN_END.test(word.text.replace(/^["'“‘(]+/, ''))) return false;
  // "3. of" or "... and": a small letter after a full stop goes on with the same sentence.
  return !(/(\.|…)["'”’)\]»]*$/u.test(word.text) && /^[a-z]/.test(next.text));
};

const splitLong = (words: ClipWord[], first: number, last: number): Array<[number, number]> => {
  if (words[last].end - words[first].start <= LONGEST_SENTENCE || last - first < 1) return [[first, last]];
  const middle = (words[first].start + words[last].end) / 2;
  const span = words[last].end - words[first].start;
  let best = first;
  let bestValue = -Infinity;
  for (let i = first; i < last; i += 1) {
    const gap = Math.min(1.5, words[i + 1].start - words[i].end);
    const value = gap * 2 + (COMMA.test(words[i].text) ? 0.5 : 0) - Math.abs(words[i].end - middle) / span;
    if (value > bestValue) { bestValue = value; best = i; }
  }
  return [...splitLong(words, first, best), ...splitLong(words, best + 1, last)];
};

export const buildSentences = (words: ClipWord[]): Sentence[] => {
  const out: Sentence[] = [];
  let first = 0;
  words.forEach((word, i) => {
    if (!endsSentence(word, words[i + 1])) return;
    for (const [a, b] of splitLong(words, first, i)) out.push({ first: a, last: b, start: words[a].start, end: words[b].end, text: words.slice(a, b + 1).map((entry) => entry.text).join(' ') });
    first = i + 1;
  });
  return out;
};

/** The sentence a word is in. */
export const sentenceOfWord = (sentences: Sentence[], word: number): number => {
  let low = 0;
  let high = sentences.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (sentences[middle].first <= word) low = middle; else high = middle - 1;
  }
  return low;
};
