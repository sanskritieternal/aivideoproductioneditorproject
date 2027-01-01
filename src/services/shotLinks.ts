// Links from other parts of the project to a shot are written as shot numbers (review tasks and annotations, scene map elements, scene wall
// scenes, extra assets). The shot number can change when shots are renumbered or one is inserted; the shot's own id (shotId, Release 1b) does not.
// This finds which numbers changed, by id, and rewrites the links, so a task or an annotation stays with its shot (audit A-002, A-004; L-08).
import type { ReviewData, ShotPrompt } from '../types';

/** Old number to new number for the shots whose number changed. Matched by shotId; a shot without an id on either side is left out. */
export const shotNumberChanges = (before: ShotPrompt[], after: ShotPrompt[]): Map<number, number> => {
  const nowById = new Map<string, number>();
  for (const shot of after) if (shot.shotId) nowById.set(shot.shotId, shot.shot);
  const changes = new Map<number, number>();
  for (const shot of before) {
    if (!shot.shotId) continue;
    const now = nowById.get(shot.shotId);
    if (now !== undefined && now !== shot.shot) changes.set(shot.shot, now);
  }
  return changes;
};

const mapNumber = (value: unknown, map: Map<number, number>): unknown => (typeof value === 'number' && map.has(value) ? map.get(value) : value);

/** A copy of `value` in which every `linkedShotNumbers` list is rewritten. Returns the same object when nothing changed. */
export const remapLinkedShotNumbers = <T>(value: T, map: Map<number, number>): T => {
  if (map.size === 0 || value === null || typeof value !== 'object') return value;
  let changed = false;
  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) {
      const next = node.map(visit);
      return next.some((entry, index) => entry !== node[index]) ? next : node;
    }
    if (node && typeof node === 'object') {
      const record = node as Record<string, unknown>;
      let copy: Record<string, unknown> | null = null;
      for (const [key, entry] of Object.entries(record)) {
        let replaced: unknown = entry;
        // A Camera plan shot names its storyboard shot by number too (audit F-0066).
        if (key === 'storyboardShot' && typeof entry === 'number') {
          replaced = mapNumber(entry, map);
        } else if (key === 'linkedShotNumbers' && Array.isArray(entry)) {
          const mapped = entry.map((number) => mapNumber(number, map));
          if (mapped.some((number, index) => number !== entry[index])) replaced = mapped;
        } else if (entry && typeof entry === 'object') {
          replaced = visit(entry);
        }
        if (replaced !== entry) { copy = copy ?? { ...record }; copy[key] = replaced; }
      }
      if (copy) { changed = true; return copy; }
    }
    return node;
  };
  const result = visit(value) as T;
  return changed ? result : value;
};

/** Review tasks and annotations that name a shot by its number. */
export const remapReviewShotLinks = (review: ReviewData, map: Map<number, number>): ReviewData => {
  if (map.size === 0) return review;
  const tasks = review.shotTasks?.map((task) => (map.has(task.shotNumber) ? { ...task, shotNumber: map.get(task.shotNumber)! } : task));
  const annotations = review.shotAnnotations?.map((note) => (map.has(note.shotNumber) ? { ...note, shotNumber: map.get(note.shotNumber)! } : note));
  const tasksChanged = tasks?.some((task, index) => task !== review.shotTasks![index]);
  const notesChanged = annotations?.some((note, index) => note !== review.shotAnnotations![index]);
  // The score and the note of a shot are filed under its number too (audit F-0312).
  const feedback = review.directorFeedback?.map((entry) => (entry.scope === 'shot' && map.has(Number(entry.targetId)) ? { ...entry, targetId: String(map.get(Number(entry.targetId))) } : entry));
  const feedbackChanged = feedback?.some((entry, index) => entry !== review.directorFeedback![index]);
  if (!tasksChanged && !notesChanged && !feedbackChanged) return review;
  return { ...review, ...(tasksChanged ? { shotTasks: tasks } : {}), ...(notesChanged ? { shotAnnotations: annotations } : {}), ...(feedbackChanged ? { directorFeedback: feedback } : {}) };
};

/** The 3D Previs shots name their storyboard shot by number (audit F-0255). Returns the same object when nothing changed. */
export const remapPrevisShotNumbers = <T extends { scenes?: Array<{ shots: Array<{ shotNumber?: number }> }> } | null>(previs: T, map: Map<number, number>): T => {
  if (map.size === 0 || !previs?.scenes?.some((scene) => scene.shots.some((shot) => map.has(shot.shotNumber!)))) return previs;
  return { ...previs, scenes: previs.scenes.map((scene) => ({ ...scene, shots: scene.shots.map((shot) => (map.has(shot.shotNumber!) ? { ...shot, shotNumber: map.get(shot.shotNumber!) } : shot)) })) };
};

/** Picks the shot a job was started for, by its fixed id: its number moves when a shot is inserted meanwhile (audit F-0290). */
export const sameShot = (target: Pick<ShotPrompt, 'shotId'> | undefined, shotNumber: number) => (shot: Pick<ShotPrompt, 'shot' | 'shotId'>): boolean =>
  (target?.shotId ? shot.shotId === target.shotId : shot.shot === shotNumber);

// When a script package import applies renumbered shots and extraAssets together, applyProjectPackage already remaps
// pre-existing extraAssets before merging the package's own (new-numbered) links, so App.tsx must not remap them twice (APP-1214).
let skipExtraAssetRemapOnce = false;
export const markPackageExtraAssetsApplied = (): void => { skipExtraAssetRemapOnce = true; };
export const consumeSkipExtraAssetRemap = (): boolean => {
  const skip = skipExtraAssetRemapOnce;
  skipExtraAssetRemapOnce = false;
  return skip;
};
