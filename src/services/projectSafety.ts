// The decisions behind "Choose Project Folder" and closing the window, kept apart from the screen so that
// they can be tested: neither may write over another project or throw work away (audit F-0012, F-0013,
// F-0090). Also the list of recent films (F-0064).

export type FolderChoice = {
  /** The folder the user picked, and whether it already holds a project. */
  folder: string;
  holdsProject: boolean;
  /** The folder of the open project; null when it has never been saved. */
  openFolder: string | null;
  /** A project saved by a newer editor is open read-only: nothing of it can be saved back. */
  readOnly: boolean;
  confirmLoad: () => Promise<boolean>;
  load: (folder: string) => Promise<unknown>;
  /** First save of a project that has no folder yet. */
  firstSave: (folder: string) => Promise<unknown>;
  /** Saves the open project where it is; null means it was not saved. */
  saveOpen: () => Promise<unknown>;
  saveAs: (folder: string) => Promise<unknown>;
};

export const applyFolderChoice = async (choice: FolderChoice): Promise<void> => {
  if (choice.holdsProject) {
    // "Not now" changes nothing: the other project must never become the folder auto-save writes into.
    if (await choice.confirmLoad()) await choice.load(choice.folder);
    return;
  }
  if (!choice.openFolder) {
    await choice.firstSave(choice.folder);
    return;
  }
  if (choice.openFolder === choice.folder) return;
  if (!choice.readOnly && !(await choice.saveOpen())) return;
  await choice.saveAs(choice.folder);
};

/**
 * A first save or a Save as is about to write into a folder. One that already holds another project is written only after
 * the person who picked it says so (APP-1312); a folder named by a caller (an agent, a run) has nobody to ask, so it is refused.
 */
export const settleSaveFolder = async (choice: {
  folder: string;
  holdsProject: boolean;
  pickedByPerson: boolean;
  askReplace: () => Promise<boolean>;
}): Promise<'free' | 'replace' | 'cancel'> => {
  if (!choice.holdsProject) return 'free';
  if (!choice.pickedByPerson) {
    throw new Error(`${choice.folder} already holds a project, so nothing was saved there. Choose a new, empty folder, or open that project.`);
  }
  return (await choice.askReplace()) ? 'replace' : 'cancel';
};

export type CloseAnswer = 'save' | 'close' | 'cancel';

export type CloseRequest = {
  folder: string | null;
  readOnly: boolean;
  /** Asked only for a project that was never saved: was anything added to it? */
  hasWork: () => boolean;
  /** True when the project is on disk afterwards. */
  save: () => Promise<boolean>;
  ask: (reason: 'save-failed' | 'never-saved') => Promise<CloseAnswer>;
};

export const decideClose = async (request: CloseRequest): Promise<'close' | 'stay'> => {
  if (request.readOnly) return 'close';
  if (request.folder) {
    if (await request.save()) return 'close';
  } else if (!request.hasWork()) return 'close';
  const reason = request.folder ? 'save-failed' : 'never-saved';
  for (;;) {
    const answer = await request.ask(reason);
    if (answer === 'close') return 'close';
    if (answer === 'cancel') return 'stay';
    if (await request.save()) return 'close';
  }
};

/** True when any part differs from the untouched one. */
export const hasAddedWork = (parts: Array<[current: unknown, untouched: unknown]>): boolean => {
  const plain = (value: unknown) => {
    if (value === null || value === undefined) return '';
    if (Array.isArray(value)) return value.length ? JSON.stringify(value) : '';
    if (typeof value === 'object') return Object.keys(value as object).length ? JSON.stringify(value) : '';
    return String(value);
  };
  return parts.some(([current, untouched]) => plain(current) !== plain(untouched));
};

/** The Dashboard shows the newest six; the Projects page lists them all. */
export const MAX_RECENT_PROJECTS = 500;

export const withRecentProject = <T extends { path: string }>(list: T[], entry: T): T[] => (
  [entry, ...list.filter((item) => item.path !== entry.path)].slice(0, MAX_RECENT_PROJECTS)
);
