// Where an Autonomous run finds a project's script, so the person is not asked for a folder the project already has (APP-1053).
// The folder also decides where the results go: the `Output` folder beside it.

export type ScriptFolderReader = {
  hasShots: (projectPath: string) => Promise<boolean>;
  /** The entries of a folder, or null when it cannot be read. */
  listDir: (dirPath: string) => Promise<Array<{ name: string; path: string; isDir: boolean }> | null>;
};

const SCRIPT_FILE = /^(4_Script\.txt|5_Shots\.md)$/i;

/** Null when the project has no shots and no script files can be told apart: then the person is asked. */
export const resolveScriptFolder = async (projectPath: string, reader: ScriptFolderReader): Promise<string | null> => {
  const root = projectPath.replace(/[\\/]+$/, '');
  const own = `${root}${root.includes('\\') ? '\\' : '/'}script`;
  // Already imported: nothing is read from the folder again, it only places Output inside the project.
  if (await reader.hasShots(projectPath)) return own;

  const holdsScript = async (dir: string) => Boolean((await reader.listDir(dir))?.some((entry) => !entry.isDir && SCRIPT_FILE.test(entry.name)));
  if (await holdsScript(own)) return own;
  // The Script Generator writes `<folder>/<film>/script`; used only when there is exactly one such film.
  const films: string[] = [];
  for (const entry of (await reader.listDir(root)) || []) {
    if (!entry.isDir) continue;
    const inner = (await reader.listDir(entry.path))?.find((child) => child.isDir && child.name.toLowerCase() === 'script');
    if (inner && await holdsScript(inner.path)) films.push(inner.path);
  }
  if (films.length === 1) return films[0];
  return (await holdsScript(root)) ? root : null;
};
