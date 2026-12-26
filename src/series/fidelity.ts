/**
 * Script to screen fidelity (plan 108, stage 9). From a prompt match report (a video model watched the clip and said for each part of the script
 * whether it is shown, partly shown or missing) the series gets a score for each scene, a total, the facts that were really shown, a trend over
 * a season and the chapters of the video. A part the model did not answer is "not checked": it is left out of every score. Pure.
 */
import type { MatchPart, MatchReport, ScriptCue } from '../cueTimeline/types.ts';
import { findEpisode } from './series.ts';
import { resolvedParts, sceneStarts } from './parts.ts';
import { findQuote, plainName } from './textMatch.ts';
import type { EpisodeChapter, EpisodeFidelity, Series, SeriesEpisode, StateFact } from './types.ts';

export type SceneScore = { scene: number; score: number | null; checked: number; shown: number; partly: number; missing: number; unchecked: number };
/** Which scene a part belongs to, or undefined when it is not known. */
export type SceneOf = (part: MatchPart) => number | undefined;

const round1 = (value: number): number => Math.round(value * 10) / 10;
const score = (shown: number, partly: number, checked: number): number | null => (checked > 0 ? round1(((shown + 0.5 * partly) / checked) * 100) : null);

/** The scene of a part by its place in the script. Without any scene heading the whole script is scene 1; text before the first heading has no scene. */
export const sceneResolver = (script: string): SceneOf => {
  const heads = sceneStarts(script);
  return (part) => {
    if (typeof part.startIndex !== 'number') return undefined;
    if (!heads.length) return 1;
    const scene = heads.filter((start) => start <= part.startIndex!).length;
    return scene > 0 ? scene : undefined;
  };
};
const resolver = (source: string | SceneOf): SceneOf => (typeof source === 'string' ? sceneResolver(source) : source);

export const fidelityByScene = (report: MatchReport, source: string | SceneOf): SceneScore[] => {
  const sceneOf = resolver(source);
  const scenes = new Map<number, SceneScore>();
  for (const part of report.parts) {
    const scene = sceneOf(part);
    if (scene === undefined) continue;
    const row = scenes.get(scene) ?? { scene, score: null, checked: 0, shown: 0, partly: 0, missing: 0, unchecked: 0 };
    row[part.status] += 1;
    if (part.status !== 'unchecked') row.checked += 1;
    scenes.set(scene, row);
  }
  return [...scenes.values()].sort((a, b) => a.scene - b.scene).map((row) => ({ ...row, score: score(row.shown, row.partly, row.checked) }));
};

/** The score of the whole report, from every part the model answered, also the parts that belong to no scene. Null when no part was checked. */
export const totalFidelity = (report: MatchReport): number | null => {
  const count = { shown: 0, partly: 0, missing: 0 };
  for (const part of report.parts) if (part.status !== 'unchecked') count[part.status] += 1;
  return score(count.shown, count.partly, count.shown + count.partly + count.missing);
};

export const toEpisodeFidelity = (report: MatchReport, source: string | SceneOf, cost?: number, now: string = report.createdAt): EpisodeFidelity => ({
  at: now, model: report.model, scenes: fidelityByScene(report, source).map((row) => ({ scene: row.scene, score: row.score })), total: totalFidelity(report), ...(cost !== undefined ? { cost } : {}),
});

/**
 * Tells each fact whether the footage showed it. A fact whose line lies in a part that is reported "missing" is "not shown"; a line in a part that is
 * "shown" or "partly" is "shown". A fact with no checked part for its line keeps what it had (a report of one clip must not wipe the result of another).
 */
export const markVerified = <T extends StateFact>(facts: T[], report: MatchReport): T[] => facts.map((fact) => {
  const quote = fact.quote?.trim();
  if (!quote) return { ...fact, verified: fact.verified ?? 'unchecked' };
  const inside = report.parts.filter((part) => part.status !== 'unchecked' && (findQuote(part.quote, quote) !== null || (plainName(part.quote).length >= 6 && plainName(quote).includes(plainName(part.quote)))));
  if (!inside.length) return { ...fact, verified: fact.verified ?? 'unchecked' };
  return { ...fact, verified: inside.some((part) => part.status !== 'missing') ? 'shown' as const : 'not shown' as const };
});

export type TrendPoint = { episodeId: string; number: number; title: string; total: number | null };
/** The totals of the episodes of one season that have a check, in order; `delta` is the last total minus the first (null with fewer than two). */
export const seasonTrend = (series: Series, seasonId: string): { points: TrendPoint[]; average: number | null; delta: number | null } => {
  const season = series.seasons.find((entry) => entry.id === seasonId);
  const points: TrendPoint[] = (season?.episodes ?? []).filter((episode) => episode.fidelity).map((episode) => ({ episodeId: episode.id, number: findEpisode(series, episode.id)?.number ?? 0, title: episode.title, total: episode.fidelity!.total }));
  const totals = points.map((point) => point.total).filter((value): value is number => value !== null);
  return { points, average: totals.length ? round1(totals.reduce((sum, value) => sum + value, 0) / totals.length) : null, delta: totals.length > 1 ? round1(totals[totals.length - 1] - totals[0]) : null };
};

// ---- chapters of the video ---------------------------------------------------------------------------------------------------------------

export const MIN_CHAPTERS = 3;
export const MIN_CHAPTER_SECONDS = 10;
const hasTime = (cue: ScriptCue): boolean => cue.endSec > cue.startSec;

/** When each part starts in the video: the earliest cue with a time that stands inside the part. Parts with no such cue are left out. */
export const chapterStarts = (episode: SeriesEpisode, cues: ScriptCue[]): EpisodeChapter[] => {
  const parts = resolvedParts(episode).filter((part) => part.movedTo === undefined);
  const starts: EpisodeChapter[] = [];
  for (const part of parts) {
    const inRange = (cue: ScriptCue) => typeof cue.startIndex === 'number' && part.ranges.some((range) => range.movedTo === undefined && cue.startIndex! >= range.bodyFrom && cue.startIndex! < range.to);
    const inText = (cue: ScriptCue) => typeof cue.startIndex !== 'number' && Boolean(cue.quote) && part.ranges.some((range) => range.movedTo === undefined && findQuote(episode.script.slice(range.bodyFrom, range.to), cue.quote!) !== null);
    const times = cues.filter((cue) => hasTime(cue) && (inRange(cue) || inText(cue))).map((cue) => cue.startSec);
    if (times.length) starts.push({ partId: part.id, seconds: Math.floor(Math.min(...times)) });
  }
  return starts;
};

export type ChaptersResult = { chapters: EpisodeChapter[]; reason?: string };
const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = whole % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${two(h)}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
};
export const formatTime = clock;

/**
 * The chapters YouTube accepts: the first at 00:00, at least three, each at least 10 seconds long. A first part that starts within the first 10 seconds
 * is moved to 00:00. When the rules cannot be met there are no chapters and the reason says why in plain words.
 * `duration` is the length of the video; with it the last chapter is checked too.
 */
export const chaptersFromParts = (parts: Array<{ id: string; title: string }>, starts: EpisodeChapter[], duration?: number): ChaptersResult => {
  const known = new Set(parts.map((part) => part.id));
  const sorted = [...new Map(starts.filter((entry) => known.has(entry.partId) && Number.isFinite(entry.seconds) && entry.seconds >= 0).map((entry) => [entry.partId, { partId: entry.partId, seconds: Math.floor(entry.seconds) }])).values()]
    .sort((a, b) => a.seconds - b.seconds);
  const title = (id: string) => parts.find((part) => part.id === id)?.title || 'a part';
  if (sorted.length < MIN_CHAPTERS) return { chapters: [], reason: `YouTube needs at least ${MIN_CHAPTERS} chapters. Only ${sorted.length} part${sorted.length === 1 ? ' has' : 's have'} a time. Add parts to the script, or set the time of each part.` };
  if (sorted[0].seconds >= MIN_CHAPTER_SECONDS) return { chapters: [], reason: `The first chapter must start at 00:00, but "${title(sorted[0].partId)}" starts at ${clock(sorted[0].seconds)}. Put a part at the start of the video.` };
  const chapters = sorted.map((entry, index) => (index === 0 ? { ...entry, seconds: 0 } : entry));
  for (let index = 0; index < chapters.length; index += 1) {
    const end = index + 1 < chapters.length ? chapters[index + 1].seconds : duration;
    if (end !== undefined && end - chapters[index].seconds < MIN_CHAPTER_SECONDS) {
      return { chapters: [], reason: `Each chapter must be at least ${MIN_CHAPTER_SECONDS} seconds long. "${title(chapters[index].partId)}" is ${Math.max(0, Math.floor(end - chapters[index].seconds))} second${end - chapters[index].seconds === 1 ? '' : 's'} long. Move its time, or join it to the part before it.` };
    }
  }
  return { chapters };
};

/** The chapters as the lines of a video description: `00:00 Title`. */
export const formatChapters = (chapters: EpisodeChapter[], parts: Array<{ id: string; title: string }>): string => chapters
  .map((chapter, index) => `${clock(chapter.seconds)} ${(parts.find((part) => part.id === chapter.partId)?.title ?? `Part ${index + 1}`).replace(/\s+/g, ' ').trim() || `Part ${index + 1}`}`).join('\n');

/** The parts of an episode as the chapter list needs them, in the order of the script. */
export const chapterParts = (episode: SeriesEpisode): Array<{ id: string; title: string }> => resolvedParts(episode).filter((part) => part.movedTo === undefined).map((part) => ({ id: part.id, title: part.title }));
