/** Time skips: a character is older, wears other looks, from a season or an episode on (plan 108, stage 13). Pure. */
import { findEpisode } from './series.ts';
import type { CastMember, CastStage, Series, SeriesLook } from './types.ts';

/** Where an episode stands in the series. `number` counts from 1 across all seasons. */
export type StagePosition = { seasonId: string; episodeId: string; number: number };

export const positionOf = (series: Series, episodeId: string): StagePosition | null => {
  const found = findEpisode(series, episodeId);
  return found ? { seasonId: found.season.id, episodeId, number: found.number } : null;
};

/** The episode number from which a stage counts. A stage with no start counts from the first episode. An unknown start never applies (NaN). */
export const stageStart = (series: Series, stage: CastStage): number => {
  if (stage.fromEpisodeId) return findEpisode(series, stage.fromEpisodeId)?.number ?? Number.NaN;
  if (stage.fromSeasonId) {
    const season = series.seasons.find((entry) => entry.id === stage.fromSeasonId);
    if (!season) return Number.NaN;
    const first = season.episodes[0];
    // An empty season has no first episode yet: the stage starts right after the last episode before it.
    if (first) return findEpisode(series, first.id)?.number ?? Number.NaN;
    return series.seasons.slice(0, series.seasons.indexOf(season)).reduce((all, entry) => all + entry.episodes.length, 0) + 1;
  }
  return 1;
};

/** The stage that holds at this position: the one that started last. A later entry wins when two start together. Null before the first stage. */
export const stageInForce = (series: Series, member: Pick<CastMember, 'stages'>, position: StagePosition): CastStage | null => {
  let best: { stage: CastStage; start: number } | null = null;
  for (const stage of member.stages ?? []) {
    const start = stageStart(series, stage);
    if (!Number.isFinite(start) || start > position.number) continue;
    if (!best || start >= best.start) best = { stage, start };
  }
  return best?.stage ?? null;
};

/** "aged 40" for a number, the words as they are otherwise ("as an old man"). */
export const ageWords = (age: string | undefined): string => {
  const text = String(age ?? '').trim();
  if (!text) return '';
  return /^\d{1,3}$/.test(text) ? `aged ${text}` : text;
};

/** The looks that belong to a stage: its `lookIds`, or all looks of the member when it names none. */
export const stageLooks = (member: Pick<CastMember, 'looks'>, stage: CastStage | null): SeriesLook[] => {
  if (!stage?.lookIds?.length) return member.looks;
  const chosen = member.looks.filter((look) => stage.lookIds!.includes(look.id));
  return chosen.length ? chosen : member.looks;
};

/** The description of a member at a position: the description, the age wording and the added words, and the looks of that stage. */
export const lookWords = (series: Series, member: CastMember, position: StagePosition): { text: string; looks: SeriesLook[]; stage: CastStage | null } => {
  const stage = stageInForce(series, member, position);
  const parts = [member.description.trim(), stage ? ageWords(stage.age) : '', stage?.descriptionAdd?.trim() ?? ''].filter(Boolean);
  return { text: parts.join(', '), looks: stageLooks(member, stage), stage };
};

/** The cast as it is in one episode: description, looks and picture of each member with a stage in force. The series is not changed. */
export const withStages = (series: Series, episodeId: string): CastMember[] => {
  const position = positionOf(series, episodeId);
  if (!position) return series.cast;
  return series.cast.map((member) => {
    const { text, looks, stage } = lookWords(series, member, position);
    if (!stage) return member;
    return { ...member, description: text, looks, ...(stage.imageUrl ? { imageUrl: stage.imageUrl } : {}) };
  });
};

/** Stages in the order they start, with the episode number each starts at; for the page. */
export const stageTimeline = (series: Series, member: CastMember): Array<{ stage: CastStage; start: number | null }> =>
  (member.stages ?? []).map((stage) => ({ stage, start: Number.isFinite(stageStart(series, stage)) ? stageStart(series, stage) : null }))
    .sort((a, b) => (a.start ?? Number.POSITIVE_INFINITY) - (b.start ?? Number.POSITIVE_INFINITY));
