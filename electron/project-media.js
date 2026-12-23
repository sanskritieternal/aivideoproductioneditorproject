// Media health of a project folder (audit E-037): which files in media/ nothing uses, which references point at a file that is gone, which
// files are copies of each other, and a cleanup that cannot lose anything.
//
// Rules this module keeps:
//  - It only reads and moves files inside <project>/media. A path that resolves outside it (a symlink, "..") is refused.
//  - A file the project still references is never moved, even when it is in the list the caller sent: the references are read again first.
//  - "Clean up" moves files into <project>/.trash/<stamp>/ with a manifest; nothing is deleted. Restore puts them back.
//  - Relink copies a found file to the exact path a reference expects, so project.json does not have to change.
const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');
const crypto = require('crypto');

const MEDIA_DIR = 'media';
const TRASH_DIR = '.trash';
const MANIFEST = 'manifest.json';
const MAX_FILES = 200000;

const toPosix = (value) => String(value).split(path.sep).join('/');

/**
 * A path without "?v=2" or "#t=1" behind it. A # or ? inside the name stays: text that still ends in a file extension is a whole name
 * ("media/take #2.mp4"). It was cut at the #, so a file in use looked unused and "Clean up" moved it to the trash (APP-1014).
 */
const withoutQuery = (text) => (/\.(?=[a-z0-9]*[a-z])[a-z0-9]{2,5}$/i.test(text) ? text : text.replace(/[?#].*$/, ''));

/** Every media path a project.json mentions, as a project-relative posix path (`media/...`). Found anywhere in the JSON, in any field. */
const referencedMediaPaths = (project) => {
  const found = new Set();
  const visit = (value) => {
    if (typeof value === 'string') {
      const text = value.trim();
      if (/^(?:data|blob):/i.test(text)) return;
      const bare = withoutQuery(text);
      let match = /^media\/.+/.exec(bare);
      if (!match) match = /(?:^|[/\\])(media\/(?:[^/\\]+\/)*[^/\\]+)$/.exec(decodeURIComponentSafe(bare.replace(/^file:\/\//, '')));
      if (match) found.add(match[1] ?? decodeURIComponentSafe(match[0]));
      return;
    }
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (value && typeof value === 'object') Object.values(value).forEach(visit);
  };
  visit(project);
  return found;
};

function decodeURIComponentSafe(value) { try { return decodeURIComponent(value); } catch { return value; } }

const walk = async (root, relative = '', out = []) => {
  let entries;
  try { entries = await fs.readdir(path.join(root, relative), { withFileTypes: true }); } catch (error) { if (error && error.code === 'ENOENT') return out; throw error; }
  for (const entry of entries) {
    if (out.length >= MAX_FILES) return out;
    const rel = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isSymbolicLink()) continue; // never follow a link out of the folder
    if (entry.isDirectory()) await walk(root, rel, out);
    else if (entry.isFile()) {
      const stat = await fs.stat(path.join(root, rel));
      out.push({ path: rel, size: stat.size, modified: stat.mtimeMs });
    }
  }
  return out;
};

const hashFile = (file) => new Promise((resolve, reject) => {
  const hash = crypto.createHash('sha256');
  fsSync.createReadStream(file).on('data', (chunk) => hash.update(chunk)).on('end', () => resolve(hash.digest('hex'))).on('error', reject);
});

/**
 * Looks at the project folder and reports. Reads project.json (the text the caller passes, or the file) and walks media/.
 * `duplicates` groups files with the same content (same size first, then the same SHA-256); the first of each group is the one to keep.
 */
const scanProjectMedia = async (folder, projectJson) => {
  const project = projectJson ?? JSON.parse(await fs.readFile(path.join(folder, 'project.json'), 'utf8'));
  const referenced = referencedMediaPaths(project);
  const files = (await walk(path.join(folder, MEDIA_DIR))).map((file) => ({ ...file, path: `${MEDIA_DIR}/${file.path}` }));
  const onDisk = new Set(files.map((file) => file.path));
  const orphans = files.filter((file) => !referenced.has(file.path));
  const missing = [...referenced].filter((ref) => !onDisk.has(ref)).sort();
  const bySize = new Map();
  for (const file of files) bySize.set(file.size, [...(bySize.get(file.size) ?? []), file]);
  const duplicates = [];
  for (const group of bySize.values()) {
    if (group.length < 2 || group[0].size === 0) continue;
    const byHash = new Map();
    for (const file of group) {
      const digest = await hashFile(path.join(folder, file.path));
      byHash.set(digest, [...(byHash.get(digest) ?? []), file]);
    }
    for (const [hash, same] of byHash) {
      if (same.length < 2) continue;
      const sorted = [...same].sort((a, b) => Number(referenced.has(b.path)) - Number(referenced.has(a.path)) || a.path.localeCompare(b.path));
      duplicates.push({ hash, size: sorted[0].size, keep: sorted[0].path, copies: sorted.slice(1).map((file) => ({ path: file.path, referenced: referenced.has(file.path) })) });
    }
  }
  const sum = (list) => list.reduce((total, file) => total + file.size, 0);
  return {
    files: files.length, bytes: sum(files), referenced: referenced.size,
    orphans: orphans.map((file) => ({ path: file.path, size: file.size })), orphanBytes: sum(orphans),
    missing, duplicates,
    reclaimableDuplicateBytes: duplicates.reduce((total, group) => total + group.size * group.copies.filter((copy) => !copy.referenced).length, 0),
  };
};

const insideMedia = async (folder, relativePath) => {
  const rel = toPosix(relativePath);
  if (!rel.startsWith(`${MEDIA_DIR}/`) || rel.split('/').includes('..')) return null;
  const absolute = path.join(folder, rel);
  const mediaRoot = await fs.realpath(path.join(folder, MEDIA_DIR));
  let real;
  try { real = await fs.realpath(absolute); } catch { return null; }
  const relation = path.relative(mediaRoot, real);
  if (relation.startsWith('..') || path.isAbsolute(relation)) return null;
  return { rel, absolute };
};

/**
 * Moves unreferenced files to <project>/.trash/<stamp>/ (keeping their folders) and writes a manifest. Files that are referenced now, or are
 * not inside media/, are skipped and reported, never moved.
 */
const moveMediaToTrash = async (folder, relativePaths, projectJson, now = new Date()) => {
  const project = projectJson ?? JSON.parse(await fs.readFile(path.join(folder, 'project.json'), 'utf8'));
  const referenced = referencedMediaPaths(project);
  const stamp = now.toISOString().replace(/[-:.]/g, '');
  const trashRoot = path.join(folder, TRASH_DIR, stamp);
  const moved = [];
  const skipped = [];
  for (const requested of relativePaths) {
    const safe = await insideMedia(folder, requested);
    if (!safe) { skipped.push({ path: String(requested), reason: 'not a file inside media/' }); continue; }
    if (referenced.has(safe.rel)) { skipped.push({ path: safe.rel, reason: 'the project still uses it' }); continue; }
    const target = path.join(trashRoot, safe.rel);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rename(safe.absolute, target);
    moved.push(safe.rel);
  }
  if (moved.length) await fs.writeFile(path.join(trashRoot, MANIFEST), `${JSON.stringify({ movedAt: now.toISOString(), files: moved }, null, 2)}\n`);
  return { stamp: moved.length ? stamp : null, moved, skipped };
};

const listTrash = async (folder) => {
  let names;
  try { names = await fs.readdir(path.join(folder, TRASH_DIR)); } catch (error) { if (error && error.code === 'ENOENT') return []; throw error; }
  const batches = [];
  for (const name of names.sort().reverse()) {
    try { const manifest = JSON.parse(await fs.readFile(path.join(folder, TRASH_DIR, name, MANIFEST), 'utf8')); batches.push({ stamp: name, movedAt: manifest.movedAt, files: manifest.files }); } catch { /* not a batch of ours */ }
  }
  return batches;
};

/** Puts a batch back where it was. A file whose place is taken again is left in the trash and reported. */
const restoreFromTrash = async (folder, stamp) => {
  if (!/^[0-9TZ]{10,30}$/.test(String(stamp))) throw new Error('Not a trash batch name.');
  const batchRoot = path.join(folder, TRASH_DIR, stamp);
  const manifest = JSON.parse(await fs.readFile(path.join(batchRoot, MANIFEST), 'utf8'));
  const restored = [];
  const kept = [];
  for (const rel of manifest.files) {
    const source = path.join(batchRoot, rel);
    const target = path.join(folder, rel);
    if (fsSync.existsSync(target)) { kept.push({ path: rel, reason: 'a file is there again' }); continue; }
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.rename(source, target);
    restored.push(rel);
  }
  if (!kept.length) await fs.rm(batchRoot, { recursive: true, force: true });
  return { restored, kept };
};

/**
 * Looks for the files the project expects but cannot find, by name, in another folder (a copy of the project, a backup, a downloads folder).
 * A candidate must have the same file name; when the project knows the size (sizes: { path: bytes }) it must match too.
 */
const findRelinkCandidates = async (searchRoot, missing, sizes = {}) => {
  const files = await walk(searchRoot);
  const byName = new Map();
  for (const file of files) byName.set(path.posix.basename(file.path), [...(byName.get(path.posix.basename(file.path)) ?? []), file]);
  return missing.map((rel) => {
    const candidates = (byName.get(path.posix.basename(rel)) ?? []).filter((file) => sizes[rel] === undefined || sizes[rel] === file.size);
    return { path: rel, found: candidates.map((file) => path.join(searchRoot, file.path)) };
  });
};

/** Copies one found file to the exact place the project expects it. Refuses to overwrite and refuses a target outside media/. */
const relinkFile = async (folder, expectedRelativePath, foundAbsolutePath) => {
  const rel = toPosix(expectedRelativePath);
  if (!rel.startsWith(`${MEDIA_DIR}/`) || rel.split('/').includes('..')) throw new Error('A relinked file must go inside media/.');
  const target = path.join(folder, rel);
  if (fsSync.existsSync(target)) throw new Error('There is already a file at that place.');
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.copyFile(foundAbsolutePath, target, fsSync.constants.COPYFILE_EXCL);
  return { path: rel };
};

module.exports = { referencedMediaPaths, scanProjectMedia, moveMediaToTrash, listTrash, restoreFromTrash, findRelinkCandidates, relinkFile, MEDIA_DIR, TRASH_DIR };
