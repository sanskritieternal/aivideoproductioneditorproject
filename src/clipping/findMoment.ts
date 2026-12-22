/** "Find the moment where …" without a model: a free search for the words themselves in the transcript. */
import { normalizeWord } from '../services/voiceTiming.ts';
import { clipEdges, clipId, fitMoment, type Limits, type Material } from './moments.ts';
import { sentenceOfWord, type Sentence } from './sentences.ts';
import type { VideoClip } from './clipTypes.ts';

export type FoundPlace = { first: number; last: number; start: number; end: number; text: string; score: number };

const SMALL = new Set('the a an and or of to in on at is are was were be been it its this that these those he she they we you i my his her their our your for with as by from about where when who what why how does do did has have had not so but if then me him them us'.split(' '));

/** The front of a longer Latin word, so "explains" finds "explained" and "shops" finds "shop". Other scripts are compared whole. */
const stem = (word: string): string => (/^[a-z]{4,}$/.test(word) ? word.replace(/(ing|ed|es|s|ly)$/, '').replace(/(.)\1$/, '$1').replace(/e$/, '') : word);
const tokens = (text: string): string[] => text.split(/\s+/).map(normalizeWord).filter(Boolean);

export const searchTranscript = (query: string, sentences: Sentence[], most = 5): FoundPlace[] => {
  const all = tokens(query);
  const useful = all.filter((word) => !SMALL.has(word));
  const wanted = [...new Set((useful.length ? useful : all).map(stem))];
  if (!wanted.length || !sentences.length) return [];
  const phrase = tokens(query).join(' ');
  const lines = sentences.map((sentence) => { const words = tokens(sentence.text); return { joined: ` ${words.join(' ')} `, stems: new Set(words.map(stem)) }; });
  // A word that is said everywhere says little about the place.
  const weight = wanted.map((word) => { const n = lines.filter((line) => line.stems.has(word)).length; return n ? Math.log(1 + sentences.length / n) : 0; });
  const missing = wanted.length - weight.filter(Boolean).length;
  const total = weight.reduce((a, b) => a + b, 0) + missing * Math.log(1 + sentences.length);
  if (!weight.some(Boolean)) return [];
  const places = sentences.map((_sentence, i) => {
    // The words may be spread over neighbouring sentences.
    let value = 0;
    wanted.forEach((word, k) => { const own = lines[i].stems.has(word); const near = lines[i + 1]?.stems.has(word); value += weight[k] * (own ? 1 : near ? 0.7 : 0); });
    if (all.length > 1 && lines[i].joined.includes(` ${phrase} `)) value = total;
    return { i, own: wanted.some((word) => lines[i].stems.has(word)), value: value / total };
  }).filter((place) => place.own && place.value >= 0.3).sort((a, b) => b.value - a.value || a.i - b.i);
  const out: FoundPlace[] = [];
  for (const place of places) {
    const sentence = sentences[place.i];
    if (out.some((entry) => Math.abs(entry.start - sentence.start) < 20)) continue;
    out.push({ first: sentence.first, last: sentence.last, start: sentence.start, end: sentence.end, text: sentence.text, score: Math.round(place.value * 100) });
    if (out.length >= most) break;
  }
  return out;
};

/** A place that was found, as a clip of whole sentences. Null when there is not enough speech around it. */
export const placeToClip = (place: Pick<FoundPlace, 'first' | 'last' | 'score'> & { title?: string; reason?: string }, material: Material, limits: Limits, captions = true): VideoClip | null => {
  const fitted = fitMoment(material, place.first, place.last, limits);
  if (!fitted) return null;
  const sentence = material.sentences[sentenceOfWord(material.sentences, place.first)];
  return {
    id: clipId(fitted.first, fitted.last), ...fitted, ...clipEdges(material.words, fitted.first, fitted.last, material.cuts, material.duration),
    score: place.score, title: place.title || sentence.text.split(' ').slice(0, 8).join(' '), reason: place.reason || 'You searched for this moment.', status: 'new', captions, crop: [], origin: 'search',
  };
};
