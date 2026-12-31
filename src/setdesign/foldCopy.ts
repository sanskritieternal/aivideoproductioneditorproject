/**
 * Set Design's Classic tab is folded into the newer tabs (plan 110). Before they first save a set,
 * the project file is copied to history/replaced, once; `classicFoldCopy` in the set remembers it.
 */
import type { SetDesignState } from '../types';

export type FoldFiles = {
  read: () => Promise<string | null>;
  write: (relativePath: string, data: string) => Promise<unknown>;
};

export const needsFoldCopy = (scene: SetDesignState | null | undefined): boolean => !!scene && !scene.classicFoldCopy;

export const copyProjectBeforeFold = async (files: FoldFiles, now: Date = new Date()): Promise<string> => {
  const file = await files.read();
  if (!file) throw new Error('project.json could not be read.');
  const path = `history/replaced/project_before-set-design-fold_${now.toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
  await files.write(path, file);
  return path;
};
