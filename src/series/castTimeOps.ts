/** Edits of cast stages, relations and story times for the Cast over time page (plan 108, stages 13 and 14). Pure: each returns a new series. */
import { newId, findEpisode } from './series.ts';
import { stageStart } from './timeSkips.ts';
import type { CastStage, EpisodeStoryTime, Series } from './types.ts';

const withMember = (series: Series, castId: string, work: (stages: CastStage[]) => CastStage[]): Series => ({
  ...series,
  cast: series.cast.map((member) => (member.id === castId ? { ...member, stages: work(member.stages ?? []) } : member)),
});

/** "s:<seasonId>" or "e:<episodeId>" or "" (from the first episode) as the select of the page writes it. */
export const startValue = (stage: Pick<CastStage, 'fromSeasonId' | 'fromEpisodeId'>): string => (stage.fromEpisodeId ? `e:${stage.fromEpisodeId}` : stage.fromSeasonId ? `s:${stage.fromSeasonId}` : '');
export const startPatch = (value: string): Pick<CastStage, 'fromSeasonId' | 'fromEpisodeId'> => ({
  fromSeasonId: value.startsWith('s:') ? value.slice(2) : undefined,
  fromEpisodeId: value.startsWith('e:') ? value.slice(2) : undefined,
});

export const addCastStage = (series: Series, castId: string, input: Partial<CastStage> = {}): Series =>
  withMember(series, castId, (stages) => [...stages, { id: newId('stage'), ...input }]);
export const patchCastStage = (series: Series, castId: string, stageId: string, patch: Partial<CastStage>): Series =>
  withMember(series, castId, (stages) => stages.map((stage) => (stage.id === stageId ? { ...stage, ...patch } : stage)));
export const removeCastStage = (series: Series, castId: string, stageId: string): Series =>
  withMember(series, castId, (stages) => stages.filter((stage) => stage.id !== stageId));

/** Words for where a stage starts. A start that points to a deleted season or episode says so. */
export const startLabel = (series: Series, stage: CastStage): string => {
  const start = stageStart(series, stage);
  if (!Number.isFinite(start)) return 'The season or episode it started at was deleted, so it does not apply';
  return stage.fromEpisodeId || stage.fromSeasonId ? `From episode ${start}` : 'From the first episode';
};

/** Sets or clears the story time of an episode. An empty label with no order clears it; an order that is not a number is refused. */
export const setStoryTime = (series: Series, episodeId: string, input: { label: string; order: string }): Series => {
  const label = input.label.trim();
  const text = input.order.trim();
  const order = text === '' ? undefined : Number(text);
  if (order !== undefined && !Number.isFinite(order)) throw new Error('The story order must be a number, for example 0, 2.5 or 12.');
  const found = findEpisode(series, episodeId);
  if (!found) return series;
  const storyTime: EpisodeStoryTime | undefined = !label && order === undefined ? undefined : { label, order: order ?? found.number };
  return { ...series, seasons: series.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => (episode.id === episodeId ? { ...episode, storyTime } : episode)) })) };
};

/** Marks or unmarks every part of the episode as a flashback. An episode with no parts cannot be marked: a flashback is a part. */
export const setFlashback = (series: Series, episodeId: string, on: boolean): Series => ({
  ...series,
  seasons: series.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => {
    if (episode.id !== episodeId) return episode;
    const parts = episode.parts ?? [];
    if (!parts.length) { if (on) throw new Error('This episode has no parts. Add a part marker to its script first; a flashback is a part of an episode.'); return episode; }
    return { ...episode, parts: parts.map((part) => ({ ...part, flashback: on || undefined })) };
  }) })),
});
