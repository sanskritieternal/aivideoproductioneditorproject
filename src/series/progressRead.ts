/** Reading the nine steps of an episode project for the Series timeline (plan 108, stage 11). The reading is cheap, cached and never blocks the page. */
import { progressRecord, type ProjectSummaryLite } from './progress.ts';
import type { Series, SeriesEpisode } from './types.ts';

export const PROGRESS_MAX_AGE_MS = 10 * 60 * 1000;
export const PROGRESS_PARALLEL = 4;

/** The folder of the project in use, or '' when the episode was never sent. */
export const projectPathOf = (episode: Pick<SeriesEpisode, 'sends'>): string => episode.sends[episode.sends.length - 1]?.projectPath ?? '';

/** Does this episode need a fresh reading? Not sent: no (the series already knows). Never read, or older than the limit: yes. */
export const needsProgressRead = (episode: Pick<SeriesEpisode, 'sends' | 'progress'>, now: number, maxAge = PROGRESS_MAX_AGE_MS): boolean => {
  if (!projectPathOf(episode)) return false;
  const at = episode.progress ? Date.parse(episode.progress.at) : NaN;
  return !Number.isFinite(at) || now - at > maxAge;
};

export type SummaryReader = (folderPath: string) => Promise<ProjectSummaryLite | null>;

/** Reads the projects of these episodes, a few at a time. A project that cannot be read gives 'unknown' for every step. */
export const readProgress = async (episodes: Array<Pick<SeriesEpisode, 'id' | 'sends'>>, read: SummaryReader, now: string, parallel = PROGRESS_PARALLEL): Promise<Map<string, ReturnType<typeof progressRecord>>> => {
  const result = new Map<string, ReturnType<typeof progressRecord>>();
  const queue = episodes.filter((episode) => projectPathOf(episode));
  const worker = async () => {
    for (let episode = queue.shift(); episode; episode = queue.shift()) {
      let summary: ProjectSummaryLite | null = null;
      try { summary = await read(projectPathOf(episode)); } catch { summary = null; }
      result.set(episode.id, progressRecord(summary, now));
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, worker));
  return result;
};

/** Puts readings on the episodes. Episodes without a reading are left as they are. */
export const withProgress = (series: Series, readings: ReadonlyMap<string, ReturnType<typeof progressRecord>>): Series => ({
  ...series,
  seasons: series.seasons.map((season) => (season.episodes.some((episode) => readings.has(episode.id))
    ? { ...season, episodes: season.episodes.map((episode) => (readings.has(episode.id) ? { ...episode, progress: readings.get(episode.id) } : episode)) }
    : season)),
});
