// Puts results that arrived late into the saved copy of the project that asked for them (see lateResults.ts).

import type { ShotPrompt } from '../types';
import type { ProjectChange } from './lateResults.ts';
import { loadProjectFromFolder, saveProjectToFolder } from './projectService.ts';
import type { ProjectParts } from './projectMerge.ts';

const openSaved = async (folder: string, listing = true) => {
  const project = await loadProjectFromFolder(folder, listing ? { listing: true } : undefined) as any;
  if (project.schemaStatus?.state === 'newer') throw new Error('It was saved by a newer version of the editor.');
  if (project.recovery) throw new Error('Its project file is damaged: open it first.');
  return project;
};

/** The saved copy of a project as the parts a background run works with (plan 109). */
export const savedParts = async (folder: string): Promise<ProjectParts> => {
  const project = await openSaved(folder, false);
  const { storyBible, references, mediaItems, timelineClips, timelineTracks, sequenceMarkers, moduleExtras, usageLedger } = project;
  return { storyBible, references, shotPrompts: project.projectHub?.shotPrompts || [], mediaItems, timelineClips, timelineTracks, sequenceMarkers, moduleExtras, usageLedger };
};

export const writeSavedParts = async (folder: string, parts: ProjectParts, changed: string[], tidyShots: (shots: ShotPrompt[]) => ShotPrompt[]): Promise<void> => {
  if (!changed.length) return;
  const project = await openSaved(folder);
  for (const part of changed) {
    if (part === 'shotPrompts') project.projectHub = { ...project.projectHub, shotPrompts: tidyShots(parts.shotPrompts) };
    else project[part] = parts[part as keyof ProjectParts];
  }
  await saveProjectToFolder(folder, project, project.name || project.storyBible?.title);
};

export const writeLateResults = async (folder: string, changes: ProjectChange[], tidyShots: (shots: ShotPrompt[]) => ShotPrompt[]): Promise<void> => {
  const project = await openSaved(folder);
  for (const { field, value } of changes) {
    const shots = field === 'shotPrompts';
    const before = shots ? project.projectHub?.shotPrompts || [] : project[field];
    const next = typeof value === 'function' ? (value as (previous: unknown) => unknown)(before) : value;
    if (shots) project.projectHub = { ...project.projectHub, shotPrompts: tidyShots(next as ShotPrompt[]) };
    else project[field] = next;
  }
  await saveProjectToFolder(folder, project, project.name || project.storyBible?.title);
};
