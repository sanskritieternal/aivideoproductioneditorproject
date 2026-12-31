/**
 * Brand kits: logos and opening/closing clips for a channel, kept in the app's data folder so a
 * kit keeps working after the user moves or deletes the files they picked.
 *
 *   <userData>/brand-kits/kits.json          the list of kits
 *   <userData>/brand-kits/<kitId>/<slot>...  the copied files
 *
 * The renderer never names a destination path: it names a kit and a slot, and the file is chosen
 * by the user in a system dialog. Paths in kits.json that point outside the brand-kits folder are
 * dropped on load and on save.
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const DIR_NAME = 'brand-kits';
const FILE_NAME = 'kits.json';
const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const LOGO_SLOTS = CORNERS.map((corner) => `logo-${corner}`);
const CLIP_SLOTS = ['intro', 'outro'];
const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
const VIDEO_EXTENSIONS = ['mp4', 'mov', 'webm', 'm4v'];
const MAX_KITS = 100;
const MAX_LOGO_BYTES = 20 * 1024 * 1024;
const MAX_CLIP_BYTES = 2 * 1024 * 1024 * 1024;
const ID_PATTERN = /^[a-z0-9-]{3,80}$/i;

const text = (value, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const number = (value, min, max, fallback) => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
};

/** True when `file` is inside `root` (after resolving), so a saved path cannot point elsewhere. */
const isInside = (root, file) => {
  const relative = path.relative(path.resolve(root), path.resolve(file));
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative);
};

const cleanAsset = (value, root, exists) => {
  if (!value || typeof value !== 'object') return undefined;
  const file = text(value.path, 1000);
  if (!file || !isInside(root, file) || !exists(file)) return undefined;
  return { path: path.resolve(file), url: pathToFileURL(path.resolve(file)).href, name: text(value.name) || path.basename(file) };
};

const COLOUR_ROLES = ['main', 'second', 'accent', 'background', 'text'];
const HEX = /^#[0-9a-f]{6}$/i;
/** The brand itself: colours, fonts and words. The page checks it in full (src/services/brandIdentity.ts); here only shapes and sizes are held. */
const cleanIdentity = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const out = {};
  const colours = {};
  for (const role of COLOUR_ROLES) {
    const colour = text(value.colours && value.colours[role], 7);
    if (HEX.test(colour)) colours[role] = colour.toUpperCase();
  }
  if (Object.keys(colours).length) out.colours = colours;
  for (const [key, max] of [['headingFont', 40], ['bodyFont', 40], ['tone', 400], ['audience', 300], ['about', 600], ['captionStyleId', 80], ['website', 300]]) {
    const kept = text(value[key], max);
    if (kept) out[key] = kept;
  }
  const words = (Array.isArray(value.bannedWords) ? value.bannedWords : []).map((word) => text(word, 60)).filter(Boolean).slice(0, 60);
  if (words.length) out.bannedWords = words;
  return Object.keys(out).length ? out : undefined;
};

/** Keeps only well-formed kits whose files are inside the brand-kits folder and still exist. */
const sanitizeKits = (value, root, exists = fs.existsSync) => {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const kits = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const id = text(entry.id, 80);
    if (!ID_PATTERN.test(id) || seen.has(id)) continue;
    seen.add(id);
    const corners = new Set();
    const logos = [];
    for (const candidate of Array.isArray(entry.logos) ? entry.logos : []) {
      const asset = cleanAsset(candidate, root, exists);
      if (!asset || !CORNERS.includes(candidate.corner) || corners.has(candidate.corner)) continue;
      corners.add(candidate.corner);
      logos.push({
        ...asset,
        corner: candidate.corner,
        sizePercent: number(candidate.sizePercent, 2, 60, 12),
        marginPx: number(candidate.marginPx, 0, 400, 40),
        opacity: number(candidate.opacity, 0.05, 1, 1),
      });
    }
    logos.sort((a, b) => CORNERS.indexOf(a.corner) - CORNERS.indexOf(b.corner));
    const kit = { id, name: text(entry.name, 80) || 'Untitled kit', logos, updatedAt: text(entry.updatedAt, 40) || new Date(0).toISOString() };
    const intro = cleanAsset(entry.intro, root, exists);
    const outro = cleanAsset(entry.outro, root, exists);
    if (intro) kit.intro = intro;
    if (outro) kit.outro = outro;
    const identity = cleanIdentity(entry.identity);
    if (identity) kit.identity = identity;
    kits.push(kit);
    if (kits.length >= MAX_KITS) break;
  }
  return kits;
};

/** The stored list: null when there is none yet, `damaged` when the file is there and cannot be read. */
const parseKits = (root) => {
  let text;
  try { text = fs.readFileSync(path.join(root, FILE_NAME), 'utf8'); } catch (error) { return { kits: null, damaged: error.code !== 'ENOENT' }; }
  try {
    const parsed = JSON.parse(text);
    if (parsed && Array.isArray(parsed.kits)) return { kits: parsed.kits, damaged: false };
  } catch { /* damaged */ }
  return { kits: null, damaged: true };
};

const readKits = (root) => sanitizeKits(parseKits(root).kits || [], root);

/** True once a damaged list has been met: its kits' folders are on disk and in no list, so nothing may be cleaned up. */
const hasSetAside = (root) => {
  try { return fs.readdirSync(root).some((name) => name.startsWith(`${FILE_NAME}.bad`)); } catch { return false; }
};

const writeKits = (root, kits) => {
  const clean = sanitizeKits(kits, root);
  fs.mkdirSync(root, { recursive: true });
  const file = path.join(root, FILE_NAME);
  // A damaged list is kept aside, never written over (audit F-0132).
  if (parseKits(root).damaged) fs.copyFileSync(file, `${file}.bad-${Date.now()}`);
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify({ version: 1, kits: clean }, null, 2), 'utf8');
  fs.renameSync(temp, file);
  return clean;
};

/** Which extensions a slot accepts, or null for an unknown slot. */
const slotRules = (slot) => {
  if (LOGO_SLOTS.includes(slot)) return { kind: 'image', extensions: IMAGE_EXTENSIONS, maxBytes: MAX_LOGO_BYTES };
  if (CLIP_SLOTS.includes(slot)) return { kind: 'video', extensions: VIDEO_EXTENSIONS, maxBytes: MAX_CLIP_BYTES };
  return null;
};

/**
 * Copies the chosen file into the kit's folder under the slot's name. Earlier files of the same
 * slot are removed. The name carries a timestamp so the editor does not show a cached image.
 */
const importAsset = ({ root, kitId, slot, sourcePath, now = Date.now() }) => {
  if (!ID_PATTERN.test(String(kitId || ''))) throw new Error('Unknown brand kit.');
  const rules = slotRules(slot);
  if (!rules) throw new Error('Unknown slot.');
  const extension = path.extname(String(sourcePath || '')).slice(1).toLowerCase();
  if (!rules.extensions.includes(extension)) throw new Error(`Choose ${rules.kind === 'image' ? 'a PNG, JPG or WEBP image' : 'an MP4, MOV, WEBM or M4V video'}.`);
  const stat = fs.statSync(sourcePath);
  if (!stat.isFile()) throw new Error('That is not a file.');
  if (stat.size > rules.maxBytes) throw new Error(rules.kind === 'image' ? 'The image is larger than 20 MB.' : 'The clip is larger than 2 GB.');
  const kitDir = path.join(root, kitId);
  fs.mkdirSync(kitDir, { recursive: true });
  for (const existing of fs.readdirSync(kitDir)) {
    if (existing.startsWith(`${slot}.`)) fs.rmSync(path.join(kitDir, existing), { force: true });
  }
  const target = path.join(kitDir, `${slot}.${now.toString(36)}.${extension}`);
  fs.copyFileSync(sourcePath, target);
  return { path: target, url: pathToFileURL(target).href, name: path.basename(String(sourcePath)) };
};

/** Removes files in kit folders that no kit refers to any more, and folders of deleted kits. */
const pruneFiles = (root, kits) => {
  if (hasSetAside(root)) return 0;
  const keep = new Set();
  for (const kit of kits) {
    for (const logo of kit.logos) keep.add(path.resolve(logo.path));
    if (kit.intro) keep.add(path.resolve(kit.intro.path));
    if (kit.outro) keep.add(path.resolve(kit.outro.path));
  }
  const ids = new Set(kits.map((kit) => kit.id));
  let removed = 0;
  let entries = [];
  try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { return 0; }
  for (const entry of entries) {
    if (!entry.isDirectory() || !ID_PATTERN.test(entry.name)) continue;
    const kitDir = path.join(root, entry.name);
    if (!ids.has(entry.name)) { fs.rmSync(kitDir, { recursive: true, force: true }); removed += 1; continue; }
    for (const file of fs.readdirSync(kitDir)) {
      const full = path.resolve(kitDir, file);
      if (!keep.has(full)) { fs.rmSync(full, { force: true }); removed += 1; }
    }
  }
  return removed;
};

const register = ({ ipcMain, app, dialog, BrowserWindow }) => {
  const root = () => path.join(app.getPath('userData'), DIR_NAME);
  const fail = (error) => ({ ok: false, error: error instanceof Error ? error.message : String(error) });
  ipcMain.handle('brandKits:load', async () => ({ kits: readKits(root()), damaged: parseKits(root()).damaged }));
  ipcMain.handle('brandKits:save', async (_event, payload) => {
    try {
      const kits = writeKits(root(), payload && payload.kits);
      pruneFiles(root(), kits);
      return { ok: true, kits };
    } catch (error) { return fail(error); }
  });
  ipcMain.handle('brandKits:importAsset', async (event, payload) => {
    try {
      const { kitId, slot } = payload || {};
      const rules = slotRules(slot);
      if (!rules || !ID_PATTERN.test(String(kitId || ''))) throw new Error('Unknown brand kit or slot.');
      const owner = BrowserWindow.fromWebContents(event.sender) || undefined;
      const picked = await dialog.showOpenDialog(owner, {
        title: rules.kind === 'image' ? 'Choose a logo image' : 'Choose a video clip',
        properties: ['openFile'],
        filters: [{ name: rules.kind === 'image' ? 'Images' : 'Videos', extensions: rules.extensions }],
      });
      if (picked.canceled || !picked.filePaths[0]) return { ok: true, canceled: true };
      return { ok: true, asset: importAsset({ root: root(), kitId, slot, sourcePath: picked.filePaths[0] }) };
    } catch (error) { return fail(error); }
  });
};

module.exports = { DIR_NAME, FILE_NAME, CORNERS, sanitizeKits, readKits, writeKits, importAsset, pruneFiles, slotRules, isInside, register };
