/**
 * Cutting a story into episodes and moving the cuts (plan 103, ADD-05). The pieces always put together the whole text again: a cut can be moved,
 * but no word can be lost. Pure.
 */
import { changeSeason, newEpisode, newSeason } from './series.ts';
import type { Series, SeriesEpisode, SeriesSeason, StorySource } from './types.ts';

const words = (text: string): number => (text.trim().match(/\S+/gu) || []).length;
export const splitParagraphs = (text: string): string[] => String(text || '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map((part) => part.replace(/^\n+|\s+$/g, '')).filter((part) => part.trim());
export const joinParagraphs = (parts: string[]): string => parts.join('\n\n');

/** Spoken and played text: about 2.3 words a second. A story is told far shorter on screen than on the page. */
const SCRIPT_WORDS_PER_SECOND = 2.3;
const STORY_WORDS_PER_SECOND = 9;
export const wordsForEpisode = (seconds: number, kind: StorySource['kind']): number => Math.max(20, Math.round(seconds * (kind === 'script' ? SCRIPT_WORDS_PER_SECOND : STORY_WORDS_PER_SECOND)));
/** How many episodes the length alone asks for. */
export const roughEpisodeCount = (text: string, seconds: number, kind: StorySource['kind']): number => Math.min(120, Math.max(1, Math.round(words(text) / wordsForEpisode(seconds, kind))));

// "Episode 3", "EP. 3", and the Hindi words for episode and part. The number may be written in Hindi digits.
const EPISODE_LINE = /^[\s#*=_\-[(]*(?:episode|ep\.?|part|\u090F\u092A\u093F\u0938\u094B\u0921|\u0915\u0921\u093C\u0940|\u0915\u095C\u0940|\u092D\u093E\u0917)\s*[-#:.]?\s*(?:\d{1,3}|[\u0966-\u096F]{1,3})(?![\d\u0966-\u096F]).{0,80}$/iu;
export const isEpisodeLine = (line: string): boolean => EPISODE_LINE.test(line.normalize('NFC').trim());

/** The paragraph numbers (from 0) where the text itself says that an episode starts. Empty when it names fewer than two. */
export const namedBreaks = (paragraphs: string[]): number[] => {
  const starts = paragraphs.map((text, index) => (isEpisodeLine(text.split('\n')[0]) ? index : -1)).filter((index) => index >= 0);
  if (starts.length < 2) return [];
  // Text before the first heading stays with episode 1.
  return [0, ...starts.slice(1)];
};

const SCENE_LINE = /^\s*(?:\d+[.)]?\s*)?(?:int\.?|ext\.?|int\.?\/ext\.?|scene|\u0926\u0943\u0936\u094D\u092F)/iu;
const TENSE_END = /[?!\u2026]["'\u201D\u2019)]*$|\.\.\.["'\u201D\u2019)]*$/u;

/** Cuts by length: close to equal pieces, and near each cut the paragraph that ends in a question or before a new scene is taken. */
export const lengthBreaks = (paragraphs: string[], count: number): number[] => {
  const wanted = Math.min(Math.max(1, Math.floor(count)), Math.max(1, paragraphs.length));
  const upTo: number[] = [];
  let total = 0;
  for (const paragraph of paragraphs) { total += words(paragraph); upTo.push(total); }
  const starts = [0];
  for (let episode = 1; episode < wanted; episode += 1) {
    const target = (total * episode) / wanted;
    const reach = (total / wanted) * 0.2;
    const first = starts[starts.length - 1] + 1;
    const last = paragraphs.length - (wanted - episode);
    let best = first;
    let bestScore = Infinity;
    for (let index = first; index <= last; index += 1) {
      const before = upTo[index - 1];
      let score = Math.abs(before - target);
      if (score <= reach) {
        if (SCENE_LINE.test(paragraphs[index])) score -= reach * 0.9;
        if (TENSE_END.test(paragraphs[index - 1].trim())) score -= reach * 0.9;
      }
      if (score < bestScore) { bestScore = score; best = index; }
    }
    starts.push(best);
  }
  return starts;
};

/** Starts that can be used: whole numbers inside the text, rising, beginning with 0. */
export const cleanStarts = (starts: number[], length: number): number[] => [...new Set([0, ...starts.filter((start) => Number.isInteger(start) && start > 0 && start < length)])].sort((a, b) => a - b);
export const cutAt = (paragraphs: string[], starts: number[]): string[] => {
  const clean = cleanStarts(starts, paragraphs.length);
  return clean.map((start, index) => joinParagraphs(paragraphs.slice(start, clean[index + 1])));
};

/** New episodes from a text. A script is also put in as the script of each episode; a story or idea still has to be written as one. */
export const episodesFromText = (text: string, kind: StorySource['kind'], starts: number[], plans: Array<Partial<SeriesEpisode>> = []): SeriesEpisode[] =>
  cutAt(splitParagraphs(text), starts).map((piece, index) => newEpisode({ title: `Episode ${index + 1}`, ...plans[index], source: piece, script: kind === 'script' ? piece : '' }));

/** True when nothing the user made would be lost by cutting the season anew. */
export const canCutAgain = (season: SeriesSeason): boolean => season.episodes.every((episode) => !episode.sends.length && (!episode.script.trim() || episode.script === episode.source) && !episode.hook && !episode.turn && !episode.cliffhanger);

const moved = (from: string, to: string, count: number, fromStart: boolean): [string, string] | null => {
  const giving = splitParagraphs(from);
  const taking = splitParagraphs(to);
  const n = Math.min(count, giving.length - 1);
  if (n < 1) return null;
  return fromStart
    ? [joinParagraphs(giving.slice(n)), joinParagraphs([...taking, ...giving.slice(0, n)])]
    : [joinParagraphs(giving.slice(0, giving.length - n)), joinParagraphs([...giving.slice(giving.length - n), ...taking])];
};

/**
 * Moves the cut after episode `index` by paragraphs: above 0 it moves later (this episode grows), below 0 earlier. The imported piece moves, and
 * the script moves with it when both scripts are still the imported text, or when there is no imported piece. Each episode keeps one paragraph.
 */
export const moveBreak = (series: Series, seasonId: string, index: number, paragraphs: number): { series: Series; moved: boolean; scriptsKept: boolean } => {
  const season = series.seasons.find((entry) => entry.id === seasonId);
  const left = season?.episodes[index];
  const right = season?.episodes[index + 1];
  if (!left || !right || !paragraphs) return { series, moved: false, scriptsKept: false };
  const later = paragraphs > 0;
  const count = Math.abs(Math.trunc(paragraphs));
  const shift = (a: string, b: string): [string, string] | null => {
    const result = later ? moved(b, a, count, true) : moved(a, b, count, false);
    return result && (later ? [result[1], result[0]] : result);
  };
  const bySource = Boolean(left.source && right.source);
  const sources = bySource ? shift(left.source, right.source) : null;
  const scriptsAreSource = left.script === left.source && right.script === right.source;
  const scripts = !bySource ? shift(left.script, right.script) : scriptsAreSource ? sources : null;
  if (!sources && !scripts) return { series, moved: false, scriptsKept: false };
  const next = changeSeason(series, seasonId, (old) => ({
    ...old,
    episodes: old.episodes.map((episode) => {
      const side = episode.id === left.id ? 0 : episode.id === right.id ? 1 : null;
      if (side === null) return episode;
      return { ...episode, ...(sources ? { source: sources[side] } : {}), ...(scripts ? { script: scripts[side] } : {}) };
    }),
  }));
  return { series: next, moved: true, scriptsKept: bySource && !scriptsAreSource && Boolean(left.script.trim() || right.script.trim()) };
};

/** Adds an empty episode after another one, or at the end. */
/** Puts new episodes in: into the last season when nothing was written there yet, else as a new season, so no work is lost. */
export const putEpisodes = (series: Series, episodes: SeriesEpisode[]): Series => {
  const last = series.seasons[series.seasons.length - 1];
  return last && canCutAgain(last)
    ? changeSeason(series, last.id, (season) => ({ ...season, episodes, paywallAfterEpisodeId: undefined }))
    : { ...series, seasons: [...series.seasons, newSeason(series.seasons.length + 1, episodes)] };
};

export const addEpisode = (series: Series, seasonId: string, afterId?: string): Series => changeSeason(series, seasonId, (season) => {
  const at = afterId ? season.episodes.findIndex((episode) => episode.id === afterId) + 1 : season.episodes.length;
  const episodes = [...season.episodes];
  episodes.splice(at || episodes.length, 0, newEpisode({ title: `Episode ${season.episodes.length + 1}` }));
  return { ...season, episodes };
});

export const removeEpisode = (series: Series, seasonId: string, episodeId: string): Series => changeSeason(series, seasonId, (season) => ({
  ...season,
  episodes: season.episodes.filter((episode) => episode.id !== episodeId),
  paywallAfterEpisodeId: season.paywallAfterEpisodeId === episodeId ? undefined : season.paywallAfterEpisodeId,
}));
