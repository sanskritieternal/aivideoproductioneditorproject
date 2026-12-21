// The folder of one film: the master folder holds one folder per film, and the script files go into its `script` folder each time a step is approved
// (GEN-064). After the import the editor project is made in the same folder, so its pictures, clips, audio and exports sit beside the script.
// Plain code with the folder calls passed in, so it runs under node's test runner.

import { slugify, type Run } from './types.ts';
import type { PackageFile } from './package.ts';

export const FILM_SCRIPT_FOLDER = 'script';

/** The folder calls the desktop app offers (the same two the package export uses). */
export type FilmBridge = { writeProjectFile: (payload: { folderPath: string; relativePath: string; data: string; encoding?: string }) => Promise<{ ok: boolean }> };

const separatorOf = (path: string): string => (path.includes(String.fromCharCode(92)) ? String.fromCharCode(92) : '/');

/** The name of a film's folder: its title and a short id, so two films with the same title never meet. Made once and kept in the run. */
export const filmFolderName = (run: Pick<Run, 'id' | 'name' | 'topic'>): string => {
  const title = slugify(run.name || run.topic || 'film').slice(0, 48).replace(/-+$/g, '') || 'film';
  const short = run.id.replace(/^run-/, '').slice(-4) || 'run';
  return `${title}-${short}`;
};

/** The full path of a film's folder inside the master folder. */
export const filmFolderPath = (master: string, run: Pick<Run, 'id' | 'name' | 'topic'>): string => {
  const base = master.replace(/[\\/]+$/, '');
  return `${base}${separatorOf(master)}${filmFolderName(run)}`;
};

/** The wizard step a package file belongs to (the script and the shots are written in step 4, the extras in step 6). */
export const stepOfPackageFile = (name: string): number => {
  if (name.startsWith('1_')) return 1;
  if (name.startsWith('2_')) return 2;
  if (name.startsWith('3_')) return 3;
  if (name.startsWith('4_') || name.startsWith('5_')) return 4;
  if (name.startsWith('Extras/')) return 6;
  return 4;
};

/** The files to write now: the ones of the steps the film has approved. */
export const filesToWrite = (run: Pick<Run, 'approved'>, files: PackageFile[]): PackageFile[] => files.filter((file) => run.approved.includes(stepOfPackageFile(file.name)) && file.text.trim() !== '');

export type FilmWrite = { folder: string; written: string[] };

/** Writes the files of the approved steps into `<film folder>/script/`. Nothing else in the folder is touched. */
export const writeFilmFiles = async (run: Pick<Run, 'id' | 'name' | 'topic' | 'approved' | 'folder'>, files: PackageFile[], master: string, bridge: FilmBridge): Promise<FilmWrite> => {
  const folder = run.folder || filmFolderPath(master, run);
  const written: string[] = [];
  for (const file of filesToWrite(run, files)) {
    const result = await bridge.writeProjectFile({ folderPath: folder, relativePath: `${FILM_SCRIPT_FOLDER}/${file.name}`, data: file.text });
    if (!result.ok) throw new Error(`The file ${file.name} could not be written into ${folder}.`);
    written.push(file.name);
  }
  return { folder, written };
};
