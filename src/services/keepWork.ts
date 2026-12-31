// What keeps work from being replaced without the person knowing (audit F-0057, F-0089, F-0096), and the
// dated copy written before something is replaced.

import { writeProjectMetaFile } from './projectService.ts';

/** Keeps what is about to be replaced in history/replaced in the project folder. Returns the path, or null when there is no folder. */
export const keepReplacedCopy = async (
  projectPath: string | null | undefined,
  kind: 'shot-list' | 'script' | 'outfits',
  data: unknown,
  now: Date = new Date(),
): Promise<string | null> => {
  if (!projectPath) return null;
  const relativePath = `history/replaced/${kind}_${now.toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
  await writeProjectMetaFile(projectPath, relativePath, JSON.stringify(data, null, 2));
  return relativePath;
};

/**
 * Adds what a new script analysis found to the cards that are there. Cards that were there before stay as
 * they are, two of them are never made into one (F-0057); the "same name" rule only decides whether a find
 * is a new card.
 */
export const addFoundCards = <T>(current: T[], found: T[], keyOf: (card: T) => string, mergeInto: (existing: T, find: T) => T): T[] => {
  const result = [...current];
  const index = new Map<string, number>();
  result.forEach((card, i) => { if (!index.has(keyOf(card))) index.set(keyOf(card), i); });
  found.forEach((find) => {
    const at = index.get(keyOf(find));
    if (at === undefined) {
      index.set(keyOf(find), result.length);
      result.push(find);
      return;
    }
    result[at] = mergeInto(result[at], find);
  });
  return result;
};

export { keepShotCards } from './keepShotCards.ts';
