// What step 5 shows around the checker's answer: plain wording for the old file names, which step an issue belongs to,
// what the checker looks at, what is left to do by hand, and writing the package files into a folder.
// Plain functions only (they run under node's test runner).

import { slugify } from './types.ts';
import type { PackageFile } from './package.ts';

/** The checker's sentences were written for the old generator folder; show them in terms of this app. */
export const plainIssueText = (text: string): string =>
  text
    .replace(/\(see PRESET_IDS\.md\)/g, "(the ids are in Library > Shot presets)")
    .replace(/ is not in PRESET_IDS\.md — confirm the id in the app/g, " is not one of the app's preset ids (Library > Shot presets)")
    .replace(/PRESET_IDS\.md/g, "the app's preset list");

/** The wizard step where an issue in a file is fixed (the shots are written in step 4 with the script). */
export const stepOfFile = (file: string): number => {
  if (file.startsWith('1_')) return 1;
  if (file.startsWith('2_')) return 2;
  if (file.startsWith('3_')) return 3;
  if (file.startsWith('4_') || file.startsWith('5_')) return 4;
  if (file.startsWith('Extras/')) return 6;
  return 4;
};

export const STEP_NAMES: Record<number, string> = { 1: 'Brief', 2: 'Research', 3: 'Bible', 4: 'Script + shots', 6: 'Extras' };

export const CHECK_AREAS: Array<{ name: string; looksAt: string }> = [
  { name: 'Fields and formats', looksAt: 'every required field is there, preset ids are the app\'s ids, no label written where an id belongs' },
  { name: 'Structure', looksAt: 'shots per beat against the structure\'s share range, one chapter per beat, title, banner and end cards' },
  { name: 'Characters', looksAt: 'each lock is repeated in the shot prompts, a voice gender for every character, one age number' },
  { name: 'Sources', looksAt: 'every narrated fact has a source, links come from the research' },
  { name: 'Extras', looksAt: 'the YouTube limits and its built-in checks, when the extra is part of the run' },
];

/** What the user still does in the app after the import (the old generator's push report). */
export const HAND_STEPS: string[] = [
  'Switch the Scene Wall on in the project. Step 7 shows whether it is on in the open project.',
  'After the import, look at the look picture on the Look page and make it if you want one.',
];

/** The folder calls the desktop app offers (the same ones the project folder uses). */
export type FolderBridge = {
  selectFolder: () => Promise<string | null>;
  writeProjectFile: (payload: { folderPath: string; relativePath: string; data: string; encoding?: string }) => Promise<{ ok: boolean }>;
  /** Reads a file of a folder (its bytes), or null when it is not there. */
  readProjectFile?: (payload: { folderPath: string; relativePath: string }) => Promise<Uint8Array | ArrayBuffer | null>;
};

export const folderBridge = (): FolderBridge | null => {
  const project = (typeof window !== 'undefined' ? (window as unknown as { electron?: { project?: Partial<FolderBridge> } }).electron?.project : null) ?? null;
  return project?.selectFolder && project.writeProjectFile ? { selectFolder: project.selectFolder, writeProjectFile: project.writeProjectFile, readProjectFile: project.readProjectFile } : null;
};

export type ExportResult = { folder: string; written: string[] } | null;

/** Writes the package files into a new folder named after the run, inside the folder the user picks. Returns null when they cancel. */
export const exportPackage = async (runName: string, files: PackageFile[], bridge: FolderBridge): Promise<ExportResult> => {
  const parent = await bridge.selectFolder();
  if (!parent) return null;
  const folder = `${parent.replace(/[\\/]+$/, '')}${parent.includes('\\') ? '\\' : '/'}${slugify(runName)}`;
  const written: string[] = [];
  for (const file of files) {
    const result = await bridge.writeProjectFile({ folderPath: folder, relativePath: file.name, data: file.text, encoding: 'utf8' });
    if (!result?.ok) throw new Error(`Could not write ${file.name}.`);
    written.push(file.name);
  }
  return { folder, written };
};
