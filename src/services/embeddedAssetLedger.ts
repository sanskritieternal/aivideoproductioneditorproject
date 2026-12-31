/**
 * Remembers which embedded (data URL) images the last successful save wrote, and where.
 *
 * A frame or reference generated in this session stays in the app as a data URL until the
 * project is reloaded. Every save used to decode each of them again and send the bytes to the
 * main process, so a save's cost grew with everything generated since the project was opened
 * (sixty new frames added more than a gigabyte to one autosave). With the ledger a save decodes
 * an embedded image once; later saves only repeat its path.
 *
 * Only the most recent save of one folder is remembered: the editor has one project open at a
 * time, and keeping older entries would keep their megabyte-sized strings alive.
 */
export type EmbeddedAssetLedger = {
  /** True when the last successful save wrote exactly this data URL to this path. */
  isWritten: (relativePath: string, url: string) => boolean;
  /** The paths the last successful save wrote this URL to. */
  writtenPaths: (url: string) => string[];
  /** Record that this save stores `url` at `relativePath`. */
  note: (relativePath: string, url: string) => void;
  /** Call once the save has succeeded; a failed save must leave the previous record in place. */
  commit: () => void;
};

const lastSave: { folderKey: string | null; written: Map<string, string> } = { folderKey: null, written: new Map() };

const toFolderKey = (folderPath: string) => folderPath.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();

export const openEmbeddedAssetLedger = (folderPath: string): EmbeddedAssetLedger => {
  const folderKey = toFolderKey(folderPath);
  const previous = lastSave.folderKey === folderKey ? lastSave.written : null;
  const seen = new Map<string, string>();
  let byUrl: Map<string, string[]> | null = null;
  return {
    isWritten: (relativePath, url) => previous?.get(relativePath) === url,
    writtenPaths: (url) => {
      byUrl = byUrl ?? pathsByUrl(previous);
      return byUrl.get(url) ?? [];
    },
    note: (relativePath, url) => { seen.set(relativePath, url); },
    commit: () => {
      lastSave.folderKey = folderKey;
      lastSave.written = seen;
    },
  };
};

const pathsByUrl = (written: Map<string, string> | null) => {
  const result = new Map<string, string[]>();
  written?.forEach((url, path) => result.set(url, [...(result.get(url) ?? []), path]));
  return result;
};

/** Where the last successful save of this folder put an address, so a clip still held in memory can be found on disk. */
export const savedPathFor = (folderPath: string, url: string, matches: (relativePath: string) => boolean = () => true): string | undefined => {
  if (lastSave.folderKey !== toFolderKey(folderPath)) return undefined;
  for (const [path, held] of lastSave.written) if (held === url && matches(path)) return path;
  return undefined;
};

/** Forget everything, e.g. when the project folder's files may have changed underneath the app. */
export const resetEmbeddedAssetLedger = () => {
  lastSave.folderKey = null;
  lastSave.written = new Map();
};
