// Where an export is written (audit F-0031). An export never takes the place of a file that is there: it gets
// a numbered name (name-2.mp4), is rendered beside it under a temporary name, and takes its own name only when
// it is finished. A render that fails or is cancelled leaves what was there as it was.
const fs = require('fs');
const path = require('path');

/** Names that running exports have taken and not yet written. */
const taken = new Set();
let counter = 0;
const key = (file) => path.resolve(file).toLowerCase();

const numbered = (wanted, isFree) => {
  const { dir, name, ext } = path.parse(wanted);
  for (let n = 1; ; n += 1) {
    const candidate = path.join(dir, n === 1 ? `${name}${ext}` : `${name}-${n}${ext}`);
    if (isFree(candidate) && !taken.has(key(candidate))) return candidate;
  }
};

/** A file to export to: render into `temp`, then `publish()` it; `discard()` when the render failed. */
const reserveOutputFile = (wanted) => {
  const free = (file) => !fs.existsSync(file);
  let finalPath = numbered(wanted, free);
  taken.add(key(finalPath));
  counter += 1;
  const parsed = path.parse(finalPath);
  // The ".tmp-base-" start is what the sweep of half-made exports removes.
  const temp = path.join(parsed.dir, `.tmp-base-out-${Date.now()}-${counter}${parsed.ext}`);
  const release = () => taken.delete(key(finalPath));
  return {
    temp,
    publish: async () => {
      // A file of that name may have been put there while rendering: keep it and take the next name.
      if (!free(finalPath)) {
        release();
        finalPath = numbered(wanted, free);
        taken.add(key(finalPath));
      }
      await fs.promises.rename(temp, finalPath);
      release();
      return finalPath;
    },
    discard: async () => {
      release();
      await fs.promises.rm(temp, { force: true }).catch(() => undefined);
    },
  };
};

/** A new or empty folder for a picture sequence: <name>, <name>-2 and so on. */
const reserveOutputFolder = (wanted) => {
  const empty = (dir) => { try { return fs.readdirSync(dir).length === 0; } catch (error) { return error.code === 'ENOENT'; } };
  const folder = numbered(wanted, empty);
  taken.add(key(folder));
  return { folder, release: () => taken.delete(key(folder)) };
};

module.exports = { reserveOutputFile, reserveOutputFolder };
