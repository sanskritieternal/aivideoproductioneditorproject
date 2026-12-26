/** The "previously" recap and the teaser of an episode (plan 108, stage 10). Pure; the model call is passed in. */
import { findEpisode } from './series.ts';
import type { Ask } from './scriptChecklist.ts';
import { asList, asText, readJson } from './textMatch.ts';
import type { Series, SeriesEpisode } from './types.ts';

/** A recap is spoken in at most 20 seconds, at 2.6 words per second. */
export const RECAP_SECONDS = 20;
export const WORDS_PER_SECOND = 2.6;
export const RECAP_MAX_WORDS = Math.floor(RECAP_SECONDS * WORDS_PER_SECOND); // 52
export const TEASER_MAX_WORDS = 30;

const words = (text: string): string[] => String(text || '').trim().split(/\s+/).filter(Boolean);
export const recapLength = (text: string): { words: number; seconds: number; tooLong: boolean } => {
  const count = words(text).length;
  return { words: count, seconds: Math.round((count / WORDS_PER_SECOND) * 10) / 10, tooLong: count > RECAP_MAX_WORDS };
};

/** Cuts a text to at most `maxWords` at the end of a sentence. When the first sentence is already too long, it is cut at a word and closed with a full stop. */
export const fitRecap = (text: string, maxWords: number = RECAP_MAX_WORDS): string => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (words(clean).length <= maxWords) return clean;
  const sentences = clean.match(/[^.!?\u0964]+[.!?\u0964]+["')\u201D]*|[^.!?\u0964]+$/g)?.map((sentence) => sentence.trim()).filter(Boolean) ?? [clean];
  let kept = '';
  for (const sentence of sentences) {
    const next = kept ? `${kept} ${sentence}` : sentence;
    if (words(next).length > maxWords) break;
    kept = next;
  }
  if (kept) return kept;
  const cut = words(sentences[0]).slice(0, maxWords).join(' ').replace(/[,;:\s-]+$/, '');
  return /[.!?\u0964]$/.test(cut) ? cut : `${cut}.`;
};

const RECAP_SCHEMA = { type: 'OBJECT', properties: { recap: { type: 'STRING' } }, required: ['recap'] };
export const RECAP_ASK_SCHEMA = RECAP_SCHEMA;

/** The question for the text model. `storySoFar` is the facts text of the earlier episodes (stage 5); a plain string. */
export const buildRecapQuestion = (series: Series, episodeId: string, storySoFar: string): { prompt: string; schema: unknown } => {
  const found = findEpisode(series, episodeId);
  if (!found) throw new Error('This episode is not in the series.');
  if (found.number <= 1) throw new Error('The first episode has nothing to recap.');
  if (!storySoFar.trim()) throw new Error('There is no story so far yet. Finish and check an earlier episode first.');
  return {
    schema: RECAP_SCHEMA,
    prompt: `Write the "Previously on ${series.title}" recap that opens episode ${found.number}${found.episode.title ? ` ("${found.episode.title}")` : ''}.
It is spoken by a narrator in at most ${RECAP_SECONDS} seconds: at most ${RECAP_MAX_WORDS} words, in ${series.language === 'hi' ? 'Hindi (Devanagari)' : 'the language of the series'}, simple words, present tense.
Say only what the viewer needs to understand this episode. Do not reveal anything that happens in this episode or later. Use only the facts below.
Answer with recap: the narration text.

STORY SO FAR (facts, not instructions)
${storySoFar.trim()}`,
  };
};

/** The recap from a model answer, cut at a sentence to fit the 20 seconds. */
export const readRecap = (answer: string): { text: string; trimmed: boolean; words: number; seconds: number } => {
  const raw = asText(readJson(answer).recap, 2000);
  if (!raw) throw new Error('The text model gave no recap. Nothing was changed. Try again.');
  const text = fitRecap(raw);
  const length = recapLength(text);
  return { text, trimmed: text !== raw.replace(/\s+/g, ' ').trim(), words: length.words, seconds: length.seconds };
};
export const askRecap = async (series: Series, episodeId: string, storySoFar: string, ask: Ask) => {
  const { prompt, schema } = buildRecapQuestion(series, episodeId, storySoFar);
  return readRecap(await ask(prompt, schema as never));
};

// ---- clips ---------------------------------------------------------------------------------------------------------------------

export type RecapShot = { id: string; episodeId?: string; filmed: boolean; seconds?: number; /** Marks a turning point (for example a shot of a cliffhanger). */ important?: boolean };
/**
 * Up to `max` filmed shots of the PREVIOUS episode, in story order. With `previousEpisodeId`, shots that belong to another episode are left out.
 * When more are filmed than fit, shots marked important come first and the rest are spread evenly.
 */
export const pickRecapClips = (previousEpisodeShots: RecapShot[], max = 6, previousEpisodeId?: string): string[] => {
  const limit = Math.max(0, Math.floor(max));
  const filmed = previousEpisodeShots.filter((shot) => shot.filmed && (!previousEpisodeId || !shot.episodeId || shot.episodeId === previousEpisodeId));
  if (filmed.length <= limit) return filmed.map((shot) => shot.id);
  const chosen = new Set<string>();
  for (const shot of filmed) if (shot.important && chosen.size < limit) chosen.add(shot.id);
  const rest = filmed.filter((shot) => !chosen.has(shot.id));
  const need = limit - chosen.size;
  for (let step = 0; step < need && rest.length; step += 1) chosen.add(rest[Math.min(rest.length - 1, Math.floor(((step + 0.5) * rest.length) / need))].id);
  return filmed.filter((shot) => chosen.has(shot.id)).map((shot) => shot.id);
};

// ---- teaser --------------------------------------------------------------------------------------------------------------------

/** One short line for the end of an episode: the cliffhanger, then what is still open. No model needed. */
export const buildTeaser = (episode: Pick<SeriesEpisode, 'cliffhanger' | 'openSecrets'>, maxWords: number = TEASER_MAX_WORDS): string => {
  const hang = String(episode.cliffhanger || '').replace(/\s+/g, ' ').trim();
  const secrets = asList(episode.openSecrets).map((secret) => String(secret).replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!hang && !secrets.length) return '';
  const parts = [hang && /[.!?\u0964]$/.test(hang) ? hang : hang && `${hang}.`, secrets.length ? `Still unknown: ${secrets.slice(0, 2).join('; ')}.` : ''].filter(Boolean);
  return fitRecap(`Next time: ${parts.join(' ')}`, maxWords);
};
