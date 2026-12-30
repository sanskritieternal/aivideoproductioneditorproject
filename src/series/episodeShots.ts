/** A shot list for an episode project (plan 108, season run): the app's own script-to-shots question, with the series setup. The model call is passed in. */
import type { ShotPrompt, StoryBible } from '../types';
import { withoutMarkers } from './parts.ts';
import { buildEpisodeProject } from './sendEpisode.ts';
import { findEpisode } from './series.ts';
import { seriesShape } from './seriesShape.ts';
import type { Series } from './types.ts';

export type ShotMaker = (script: string, guidelines: string, style: string | undefined, aspectRatio: string) => Promise<ShotPrompt[]>;
const EMPTY: StoryBible = { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' };

/** What the shot question needs for one episode: its script without part markers, the guidelines of the project, the visual style and the picture shape. */
export const shotInput = (series: Series, episodeId: string, now: string): { script: string; guidelines: string; style?: string; aspectRatio: string } => {
  const found = findEpisode(series, episodeId);
  if (!found) throw new Error('This episode is not in the series any more.');
  const script = withoutMarkers(found.episode.script).trim();
  if (!script) throw new Error(`Episode ${found.number} has no script to break into shots.`);
  const bible = buildEpisodeProject(series, episodeId, EMPTY, now).storyBible;
  return { script, guidelines: bible.productionGuidelines || '', style: series.setup?.filmLook || series.style || undefined, aspectRatio: seriesShape(series, found.episode).format };
};

/** The shot list, numbered from 1 in order. An empty answer is an error, never an empty project. */
export const makeShotList = async (series: Series, episodeId: string, make: ShotMaker, now: string = new Date().toISOString()): Promise<ShotPrompt[]> => {
  const input = shotInput(series, episodeId, now);
  const shots = await make(input.script, input.guidelines, input.style, input.aspectRatio);
  if (!Array.isArray(shots) || shots.length === 0) throw new Error('The text model gave no shots. Nothing was changed.');
  return shots.map((shot, at) => ({ ...shot, shot: at + 1 }));
};
