// A second copy of the recent-projects list, kept in the editor's own data folder (audit A-015).
// The list lives in the page's localStorage; clearing it, or a profile reset, used to lose every project from the list.
// The page writes the list here on every change and reads it back when its own copy is missing.
const fs = require('fs/promises');
const path = require('path');

const FILE_NAME = 'recent-projects.json';
const MAX_ENTRIES = 500;

/** Keeps only well-formed entries: a path and a name that are text. Anything else in the file is dropped. */
const sanitize = (value) => {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || typeof item.path !== 'string' || !item.path.trim() || seen.has(item.path)) continue;
    seen.add(item.path);
    const entry = { path: item.path, name: typeof item.name === 'string' ? item.name : '', lastOpened: typeof item.lastOpened === 'string' ? item.lastOpened : '' };
    if (typeof item.lastSavedAt === 'string') entry.lastSavedAt = item.lastSavedAt;
    if (typeof item.projectGroup === 'string') entry.projectGroup = item.projectGroup;
    if (typeof item.projectSubgroup === 'string') entry.projectSubgroup = item.projectSubgroup;
    out.push(entry);
    if (out.length >= MAX_ENTRIES) break;
  }
  return out;
};

const createRecentProjectsStore = ({ dir }) => {
  const filePath = path.join(dir, FILE_NAME);
  return {
    filePath,
    /** The saved list, or an empty list when there is no file or it cannot be read. */
    async read() {
      try { return sanitize(JSON.parse(await fs.readFile(filePath, 'utf8'))); } catch { return []; }
    },
    /** Replaces the saved list. Written to a temporary file first, so a crash never leaves half a file. */
    async write(list) {
      const clean = sanitize(list);
      await fs.mkdir(dir, { recursive: true });
      const temp = `${filePath}.tmp`;
      await fs.writeFile(temp, JSON.stringify(clean, null, 2), 'utf8');
      await fs.rename(temp, filePath);
      return clean.length;
    },
  };
};

module.exports = { createRecentProjectsStore, sanitize, FILE_NAME, MAX_ENTRIES };
