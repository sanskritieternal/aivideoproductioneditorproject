/**
 * A reusable 3D stage and camera scores kept on a place of the world book (plan 108, stage 8). Pure.
 * The stage lives in `series.worldbook.stages[entryId]`. A project holds ONE Set Design scene (`project.setDesign`) and a list of saved
 * Choreography scores, so "next to it" is: the series stage is handed back as an alternative scene (the caller stores it, for example in
 * the Set Design library) and the scores are added to the library with a name suffix.
 */
import type { ChoreographyState } from '../choreography/types.ts';
import { saveScore } from '../choreography/scoreLibrary.ts';
import type { SetDesignState } from '../types';
import { textMark } from './textMatch.ts';
import type { PlaceStage, Series } from './types.ts';
import { entriesOf } from './worldbook.ts';

export const STAGE_LIMIT_BYTES = 5 * 1024 * 1024;

export type StageInput = { scene: unknown; models?: PlaceStage['models']; scores?: PlaceStage['scores'] };

const encoder = new TextEncoder();
/** The size of the scene as it is saved: the bytes of its JSON. */
export const sceneBytes = (scene: unknown): number => {
  try { return encoder.encode(JSON.stringify(scene ?? null)).length; } catch { return Number.POSITIVE_INFINITY; }
};
const mb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** Region and environment entries can carry a stage. */
export const stageEntries = (series: Series): Array<{ id: string; name: string; kind: 'region' | 'environment' }> => [
  ...entriesOf(series.worldbook, 'regions').map((entry) => ({ id: entry.id, name: entry.name, kind: 'region' as const })),
  ...entriesOf(series.worldbook, 'environments').map((entry) => ({ id: entry.id, name: entry.name, kind: 'environment' as const })),
];

const cleanModels = (models: PlaceStage['models'] | undefined): PlaceStage['models'] => {
  const result: PlaceStage['models'] = [];
  for (const model of models ?? []) {
    const path = String(model?.path ?? '').trim();
    if (!path) throw new Error('A model file has no path. Models are kept as a path only.');
    if (/^data:/i.test(path) || path.length > 2000) throw new Error('A model file must be kept as a path on this computer, not as the file itself.');
    if (!result.some((entry) => entry.path === path)) result.push({ name: String(model.name || path.split(/[\\/]/).pop() || path), path });
  }
  return result;
};
const cleanScores = (scores: PlaceStage['scores'] | undefined): PlaceStage['scores'] =>
  (scores ?? []).filter((score) => score && String(score.text ?? '').trim()).map((score, at) => ({ id: score.id || `score-${at + 1}`, name: String(score.name || `Score ${at + 1}`), text: String(score.text) }));

const needEntry = (series: Series, entryId: string) => {
  if (!stageEntries(series).some((entry) => entry.id === entryId)) throw new Error('This place is not in the world book. A stage can only be kept on a map region or an environment.');
};
const withStages = (series: Series, stages: Record<string, PlaceStage>, now: string): Series => ({ ...series, worldbook: { ...series.worldbook, stages }, updatedAt: now });

/** Puts a stage on a place, or replaces the one that is there. Throws a plain message when it is too big or the place is unknown. */
export const attachStage = (series: Series, entryId: string, input: StageInput, now: string = new Date().toISOString()): Series => {
  needEntry(series, entryId);
  if (input.scene === null || input.scene === undefined || typeof input.scene !== 'object') throw new Error('There is no 3D scene to keep. Build one on the Set Design page first.');
  const bytes = sceneBytes(input.scene);
  if (bytes > STAGE_LIMIT_BYTES) throw new Error(`This 3D scene is ${mb(bytes)}. A stage can be at most ${mb(STAGE_LIMIT_BYTES)}. Remove some objects, or keep big model files as files on disk.`);
  const stage: PlaceStage = { scene: input.scene, models: cleanModels(input.models), scores: cleanScores(input.scores), updatedAt: now, bytes };
  return withStages(series, { ...(series.worldbook.stages ?? {}), [entryId]: stage }, now);
};

/** Changes the scene of the stage that is there; models and scores stay unless given. */
export const replaceStage = (series: Series, entryId: string, input: StageInput, now: string = new Date().toISOString()): Series => {
  const old = series.worldbook.stages?.[entryId];
  if (!old) throw new Error('This place has no stage yet.');
  return attachStage(series, entryId, { scene: input.scene, models: input.models ?? old.models, scores: input.scores ?? old.scores }, now);
};

export const removeStage = (series: Series, entryId: string, now: string = new Date().toISOString()): Series => {
  const stages = series.worldbook.stages;
  if (!stages || !(entryId in stages)) return series;
  const { [entryId]: _gone, ...rest } = stages;
  return withStages(series, rest, now);
};

/** Model paths of the stage that do not exist on this computer. `exists` is passed in. */
export const missingModels = (stage: PlaceStage, exists: (path: string) => boolean): Array<{ name: string; path: string }> => stage.models.filter((model) => !exists(model.path));

export const addScoreTemplate = (series: Series, entryId: string, score: { name: string; text: string; id?: string }, now: string = new Date().toISOString()): Series => {
  const stage = series.worldbook.stages?.[entryId];
  if (!stage) throw new Error('This place has no stage yet.');
  if (!score.text.trim()) throw new Error('The camera score is empty.');
  const name = score.name.trim() || `Score ${stage.scores.length + 1}`;
  const id = score.id || `score-${now}-${stage.scores.length + 1}`;
  const scores = stage.scores.some((entry) => entry.name === name) ? stage.scores.map((entry) => (entry.name === name ? { ...entry, text: score.text } : entry)) : [...stage.scores, { id, name, text: score.text }];
  return withStages(series, { ...series.worldbook.stages, [entryId]: { ...stage, scores, updatedAt: now } }, now);
};
export const removeScoreTemplate = (series: Series, entryId: string, scoreId: string, now: string = new Date().toISOString()): Series => {
  const stage = series.worldbook.stages?.[entryId];
  if (!stage) return series;
  return withStages(series, { ...series.worldbook.stages, [entryId]: { ...stage, scores: stage.scores.filter((entry) => entry.id !== scoreId), updatedAt: now } }, now);
};

// ---- into and out of a project -------------------------------------------------------------------------------------------------

/** What the project keeps. `appliedMark` is saved by the caller with the project: the mark of the series scene that was put in last. */
export type ProjectStageState = { setDesign: SetDesignState | null; choreography: ChoreographyState; appliedMark?: string };
export type StageIntoProject = {
  setDesign: SetDesignState | null;
  choreography: ChoreographyState;
  appliedMark?: string;
  sceneApplied: boolean;
  /** Set when the project's own scene was kept: the series scene to store next to it (for example in the Set Design library). */
  alternative?: { name: string; scene: SetDesignState };
  scoresAdded: string[];
  note: string;
};

const sceneMark = (scene: unknown) => textMark(JSON.stringify(scene ?? null));
const isEmptyScene = (scene: SetDesignState | null): boolean => !scene || !(scene.assets?.length);

const freeScoreName = (state: ChoreographyState, base: string, text: string): string | null => {
  const existing = state.savedScores ?? [];
  const sameName = (name: string) => existing.find((entry) => entry.name === name);
  if (!sameName(base)) return base;
  if (sameName(base)?.scoreText === text) return null; // already there, nothing to add
  for (let n = 2; n < 100; n += 1) {
    const name = `${base} ${n}`;
    const found = sameName(name);
    if (!found) return name;
    if (found.scoreText === text) return null;
  }
  return `${base} ${Date.now()}`;
};

/**
 * Puts the stage into a project. The scene goes in when the project has no scene, or its scene is still the one this function put in
 * (unchanged). A scene the owner built or edited is never overwritten: it is returned as `alternative` named "Great Hall (series)".
 * Scores go into the score library as "<name> – <score>"; a score with that name and other text gets a number.
 */
export const stageIntoProject = (stage: PlaceStage, name: string, project: ProjectStageState): StageIntoProject => {
  const scene = stage.scene as SetDesignState;
  const label = `${name.trim() || 'Stage'} (series)`;
  const owner = project.setDesign;
  const untouched = isEmptyScene(owner) || (project.appliedMark !== undefined && sceneMark(owner) === project.appliedMark);
  let choreography = project.choreography;
  const scoresAdded: string[] = [];
  for (const score of stage.scores) {
    const wanted = freeScoreName(choreography, `${name.trim() || 'Stage'} - ${score.name}`, score.text);
    if (wanted === null) continue;
    choreography = saveScore(choreography, wanted, score.text);
    scoresAdded.push(wanted);
  }
  if (untouched) {
    return { setDesign: scene, choreography, appliedMark: sceneMark(scene), sceneApplied: true, scoresAdded, note: `${label} is now the Set Design scene of this project.` };
  }
  return {
    setDesign: owner, choreography, appliedMark: project.appliedMark, sceneApplied: false, alternative: { name: label, scene }, scoresAdded,
    note: `This project already has its own Set Design scene, so it was kept. The series stage is saved next to it as "${label}".`,
  };
};

/** Takes the project's Set Design scene and chosen saved scores as a stage input (to attach to a place). */
export const stageFromProject = (project: ProjectStageState, scoreIds: string[] = []): StageInput => {
  if (isEmptyScene(project.setDesign)) throw new Error('This project has no 3D scene yet. Build one on the Set Design page first.');
  const saved = project.choreography.savedScores ?? [];
  const scores = scoreIds.map((id) => saved.find((entry) => entry.id === id)).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)).map((entry) => ({ id: entry.id, name: entry.name, text: entry.scoreText }));
  // Choreography models are kept inside the project as base64, so only model objects of the Set Design scene that point to a file count.
  const models = (project.setDesign?.assets ?? [])
    .filter((asset) => asset.kind === 'model' && asset.url && !/^(data|blob):/i.test(asset.url))
    .map((asset) => ({ name: asset.name, path: String(asset.url).replace(/^file:\/\/\/?/i, '') }));
  return { scene: project.setDesign, models, scores };
};
