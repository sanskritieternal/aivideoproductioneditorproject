/** Puts the stages of the places an episode uses into its project (plan 108, stage 8). Pure: the caller saves the result. */
import { stageIntoProject, type ProjectStageState } from './placeStage.ts';
import type { PlaceStage, Series, SeriesEpisode } from './types.ts';
import { entriesOf } from './worldbook.ts';

export type UsedStage = { entryId: string; name: string; stage: PlaceStage };

/** The places this episode uses that carry a stage, in the order of the world book (regions first). */
export const stagesUsedBy = (series: Series, episode: Pick<SeriesEpisode, 'uses'>): UsedStage[] => {
  const stages = series.worldbook.stages ?? {};
  const out: UsedStage[] = [];
  for (const key of ['regions', 'environments'] as const) {
    for (const id of episode.uses?.[key] ?? []) {
      const stage = stages[id];
      const name = entriesOf(series.worldbook, key).find((entry) => entry.id === id)?.name || 'Place';
      if (stage && !out.some((item) => item.entryId === id)) out.push({ entryId: id, name, stage });
    }
  }
  return out;
};

export type StageGlueResult = {
  project: ProjectStageState;
  /** Series scenes that were not put in because the project has its own scene (or already got another stage). Store them next to it. */
  alternatives: Array<{ name: string; scene: unknown }>;
  scoresAdded: string[];
  /** Entry ids of the stages that were read. The link keeps them (`SeriesEpisodeLink.stages`). */
  stageIds: string[];
  notes: string[];
};

/**
 * The first place's scene becomes the project's Set Design scene when the project has none (or still has the one this put in);
 * a scene the owner built is never overwritten. Every later place only adds its camera scores and keeps its scene as an alternative,
 * because a project holds one scene. Returns what changed; with no stages it returns the project as it was.
 */
export const applyStagesToProject = (series: Series, episode: Pick<SeriesEpisode, 'uses'>, project: ProjectStageState): StageGlueResult => {
  const used = stagesUsedBy(series, episode);
  let state = project;
  const alternatives: StageGlueResult['alternatives'] = [];
  const scoresAdded: string[] = [];
  const notes: string[] = [];
  used.forEach((item, at) => {
    // After the first place the project holds a scene of the series; it must not be replaced by the next one.
    const input = at === 0 ? state : { ...state, appliedMark: undefined };
    const result = stageIntoProject(item.stage, item.name, input);
    state = { setDesign: result.setDesign, choreography: result.choreography, appliedMark: result.appliedMark };
    if (result.alternative) alternatives.push({ name: result.alternative.name, scene: result.alternative.scene });
    scoresAdded.push(...result.scoresAdded);
    notes.push(result.note);
  });
  return { project: state, alternatives, scoresAdded, stageIds: used.map((item) => item.entryId), notes };
};
