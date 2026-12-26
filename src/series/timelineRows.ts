/** The timeline of a series (plan 108, stage 2): seasons that open and close, rows that are drawn only when they are on screen. Pure. */
import { episodeState } from './series.ts';
import type { Series, SeriesEpisode, SeriesSeason } from './types.ts';
import { PROGRESS_STEPS, type ProgressStep, type StepState } from './typesExtra.ts';

export type TimelineRow =
  | { kind: 'season'; season: SeriesSeason; index: number; from: number; to: number; count: number; open: boolean }
  | { kind: 'episode'; episode: SeriesEpisode; season: SeriesSeason; number: number };
export type TimelineOrder = 'release' | 'story';

/** Episodes of a season in story order: those with a story time by their number, the others keep their place. */
export const inStoryOrder = (episodes: SeriesEpisode[]): SeriesEpisode[] => {
  const keyed = episodes.map((episode, at) => ({ episode, at, key: episode.storyTime?.order ?? null }));
  if (!keyed.some((entry) => entry.key !== null)) return episodes;
  return [...keyed].sort((a, b) => (a.key ?? a.at) - (b.key ?? b.at) || a.at - b.at).map((entry) => entry.episode);
};

export const flattenTimeline = (series: Series, open: ReadonlySet<string>, order: TimelineOrder = 'release'): TimelineRow[] => {
  const rows: TimelineRow[] = [];
  let number = 0;
  series.seasons.forEach((season, index) => {
    const from = number + 1;
    const to = number + season.episodes.length;
    const isOpen = open.has(season.id);
    rows.push({ kind: 'season', season, index, from, to, count: season.episodes.length, open: isOpen });
    const numbers = new Map(season.episodes.map((episode, at) => [episode.id, from + at]));
    if (isOpen) for (const episode of order === 'story' ? inStoryOrder(season.episodes) : season.episodes) rows.push({ kind: 'episode', episode, season, number: numbers.get(episode.id)! });
    number = to;
  });
  return rows;
};

/** The rows to draw: those in view, with a few more above and below. */
export const windowRows = (total: number, scrollTop: number, viewport: number, rowHeight = 34, overscan = 4): { from: number; to: number } => {
  const from = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const to = Math.min(total, Math.ceil((scrollTop + Math.max(viewport, rowHeight)) / rowHeight) + overscan);
  return { from, to };
};

/** The nine steps of an episode project as last read. Without a reading the steps follow what the series knows: no project means not started. */
export const stepStates = (episode: SeriesEpisode): Record<ProgressStep, StepState> => {
  if (episode.progress) return episode.progress.steps;
  const sent = episode.sends.length > 0;
  const state = episodeState(episode);
  const base: StepState = sent ? 'part' : 'none';
  return Object.fromEntries(PROGRESS_STEPS.map((step) => [step, step === 'script' ? (episode.script.trim() ? 'done' : 'none') : step === 'setup' ? (sent ? 'done' : 'none') : step === 'filming' && (state === 'Final' || state === 'Finished') ? 'done' : base === 'part' && step === 'world' ? 'part' : 'none'])) as Record<ProgressStep, StepState>;
};

export const factsLabel = (episode: SeriesEpisode): { text: string; tone: 'ok' | 'warn' | 'muted' } => {
  const after = episode.after;
  if (!after) return { text: '-', tone: 'muted' };
  const open = after.facts.filter((fact) => fact.verified === 'not shown').length;
  if (!after.checked) return { text: `${after.facts.length} facts not confirmed`, tone: 'warn' };
  return open ? { text: `${open} not seen on screen`, tone: 'warn' } : { text: 'confirmed', tone: 'ok' };
};
export const fidelityLabel = (episode: SeriesEpisode): string => (episode.fidelity?.total == null ? '-' : `${episode.fidelity.total}%`);
export const episodeNumbers = (series: Series): number => series.seasons.reduce((sum, season) => sum + season.episodes.length, 0);
