// Puts results that arrived late into the saved copy of the project that asked for them (see lateResults.ts).

import type { ShotPrompt } from '../types';
import type { ProjectChange } from './lateResults.ts';
import { loadProjectFromFolder, saveProjectToFolder } from './projectService.ts';

export const writeLateResults = async (folder: string, changes: ProjectChange[], tidyShots: (shots: ShotPrompt[]) => ShotPrompt[]): Promise<void> => {
  const project = await loadProjectFromFolder(folder, { listing: true }) as any;
  if (project.schemaStatus?.state === 'newer') throw new Error('It was saved by a newer version of the editor.');
  if (project.recovery) throw new Error('Its project file is damaged: open it first.');
  for (const { field, value } of changes) {
    const shots = field === 'shotPrompts';
    const before = shots ? project.projectHub?.shotPrompts || [] : project[field];
    const next = typeof value === 'function' ? (value as (previous: unknown) => unknown)(before) : value;
    if (shots) project.projectHub = { ...project.projectHub, shotPrompts: tidyShots(next as ShotPrompt[]) };
    else project[field] = next;
  }
  await saveProjectToFolder(folder, project, project.name || project.storyBible?.title);
};
