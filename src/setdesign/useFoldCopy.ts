import { useEffect, useRef } from 'react';
import type { SetDesignState } from '../types';
import { readProjectMetaFile, writeProjectMetaFile } from '../services/projectService.ts';
import { notify } from '../services/appDialogs';
import { copyProjectBeforeFold, needsFoldCopy } from './foldCopy.ts';

/** Keeps the copy of foldCopy.ts when Set Design opens on a saved set that has none yet. */
export const useFoldCopy = (projectPath: string | null | undefined, scene: SetDesignState | null, onChange: (next: SetDesignState) => void) => {
  const latest = useRef({ projectPath, scene, onChange });
  latest.current = { projectPath, scene, onChange };
  const running = useRef<string | null>(null);
  const needed = !!projectPath && needsFoldCopy(scene);
  useEffect(() => {
    if (!needed || !projectPath || running.current === projectPath) return;
    running.current = projectPath;
    void (async () => {
      try {
        const path = await copyProjectBeforeFold({
          read: () => readProjectMetaFile(projectPath, 'project.json'),
          write: (relativePath, data) => writeProjectMetaFile(projectPath, relativePath, data),
        });
        const now = latest.current;
        if (now.projectPath === projectPath && now.scene) now.onChange({ ...now.scene, classicFoldCopy: path });
      } catch (error) {
        notify(`A copy of the project file could not be kept before Set Design changes it: ${error instanceof Error ? error.message : 'unknown error'}`);
      } finally {
        running.current = null;
      }
    })();
  }, [needed, projectPath]);
};
