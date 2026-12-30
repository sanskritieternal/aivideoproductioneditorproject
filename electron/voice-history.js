/**
 * Voice history store: the audio of every voice-over the Voice page made, and the list that describes them, kept in the app's data folder.
 *
 *   <userData>/voice-history/index.json     the list (newest first), see src/services/voiceHistory.ts
 *   <userData>/voice-history/<id>.<ext>     one audio file per entry
 *
 * The page never names a path: it names an entry id, and an id is checked to be a plain file name (letters, digits, dot, dash, underscore).
 * A file is only ever written, read or deleted for an id that is in the list. The list is kept inside its limits (count and size) by
 * dropping the oldest entries and deleting their files. All work here is synchronous, so two saves cannot interleave.
 * Pure of Electron (createStore takes a folder), so it runs under node's test runner.
 *
 *   voiceHistory:list    ()                      -> { ok, entries, totalBytes, limits }
 *   voiceHistory:save    { entry, bytes }        -> { ok, entry, dropped } | { ok:false, error }
 *   voiceHistory:read    { id }                  -> { ok, bytes, mime, entry } | { ok:false, error }
 *   voiceHistory:remove  { id }                  -> { ok }
 *   voiceHistory:clear   ()                      -> { ok, removed }
 */

const fs = require('fs');
const path = require('path');
const { HISTORY_LIMITS, addEntry, historyExtension, isSafeHistoryId, removeEntry, sanitiseIndex, totalBytes } = require('../src/services/voiceHistory.ts');

const DIR_NAME = 'voice-history';
const INDEX_FILE = 'index.json';
/** One clip larger than this is refused (a minute of speech is a few megabytes). */
const MAX_CLIP_BYTES = 60 * 1024 * 1024;
/** A stray audio file is only deleted when it is older than this, so a clip that is being saved right now is never taken. */
const STRAY_AFTER_MS = 60 * 60 * 1000;

const toBuffer = (bytes) => {
  if (Buffer.isBuffer(bytes)) return bytes;
  if (bytes instanceof Uint8Array) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes && bytes.type === 'Buffer' && Array.isArray(bytes.data)) return Buffer.from(bytes.data);
  return null;
};

const createStore = (dir, limits = HISTORY_LIMITS) => {
  const indexPath = path.join(dir, INDEX_FILE);
  const fileOf = (entry) => path.join(dir, `${entry.id}.${historyExtension(entry.mime)}`);

  let damaged = false;
  const readIndex = () => {
    let text;
    try { text = fs.readFileSync(indexPath, 'utf8'); } catch (error) { damaged = error.code !== 'ENOENT'; return []; }
    try { const entries = sanitiseIndex(JSON.parse(text)); damaged = false; return entries; } catch {
      // An unreadable list is set aside, not thrown away, and no audio is deleted because of it.
      damaged = true;
      try { fs.renameSync(indexPath, `${indexPath}.bad`); } catch { /* kept where it is */ }
      return [];
    }
  };
  // Written beside the index and moved into place, so a crash never leaves half a list.
  const writeIndex = (entries) => {
    fs.mkdirSync(dir, { recursive: true });
    const partial = `${indexPath}.tmp`;
    fs.writeFileSync(partial, JSON.stringify({ version: 1, entries }));
    fs.renameSync(partial, indexPath);
  };
  const removeFile = (entry) => { try { fs.rmSync(fileOf(entry), { force: true }); } catch { /* left for the next clean-up */ } };

  const list = () => {
    let entries = readIndex();
    // An entry whose file is gone is dropped. An audio file that is in no entry and is over an hour old (a crash between the file and the
    // list) is deleted, but never when the list itself could not be read.
    const present = entries.filter((entry) => fs.existsSync(fileOf(entry)));
    if (present.length !== entries.length) { writeIndex(present); entries = present; }
    // The set-aside list stays on disk, so this holds for the next call too (audit F-0498).
    if (!damaged && !fs.existsSync(`${indexPath}.bad`)) {
      try {
        const known = new Set(entries.map((entry) => path.basename(fileOf(entry))));
        for (const name of fs.readdirSync(dir)) {
          if (name === INDEX_FILE || name.endsWith('.tmp') || name.endsWith('.bad') || known.has(name)) continue;
          const file = path.join(dir, name);
          if (Date.now() - fs.statSync(file).mtimeMs > STRAY_AFTER_MS) fs.rmSync(file, { force: true });
        }
      } catch { /* the folder does not exist yet */ }
    }
    return entries;
  };

  const save = (payload) => {
    const buffer = toBuffer(payload && payload.bytes);
    if (!buffer || !buffer.length) return { ok: false, error: 'The clip has no sound to keep.' };
    if (buffer.length > MAX_CLIP_BYTES) return { ok: false, error: 'The clip is too big to keep in the history.' };
    const given = payload.entry && typeof payload.entry === 'object' ? payload.entry : null;
    // The size is what was received, not what the page says.
    const [entry] = sanitiseIndex([given ? { ...given, size: buffer.length } : null]);
    if (!entry) return { ok: false, error: 'The clip could not be added to the history (no valid id or text).' };
    fs.mkdirSync(dir, { recursive: true });
    const existing = readIndex();
    const replaced = existing.find((old) => old.id === entry.id);
    fs.writeFileSync(fileOf(entry), buffer);
    const { index, dropped } = addEntry(existing, entry, limits);
    writeIndex(index);
    // An older file of this id with another type is gone; so are the files of the entries that were dropped.
    if (replaced && fileOf(replaced) !== fileOf(entry)) removeFile(replaced);
    for (const id of dropped) { const old = existing.find((item) => item.id === id); if (old) removeFile(old); }
    return { ok: true, entry, dropped };
  };

  const read = (id) => {
    if (!isSafeHistoryId(id)) return { ok: false, error: 'That clip is not in the history.' };
    const entry = readIndex().find((item) => item.id === id);
    if (!entry) return { ok: false, error: 'That clip is not in the history.' };
    try { return { ok: true, bytes: fs.readFileSync(fileOf(entry)), mime: entry.mime, entry }; } catch { return { ok: false, error: 'The audio file of that clip is gone.' }; }
  };

  const remove = (id) => {
    if (!isSafeHistoryId(id)) return { ok: false };
    const entries = readIndex();
    const entry = entries.find((item) => item.id === id);
    if (!entry) return { ok: true };
    writeIndex(removeEntry(entries, id));
    removeFile(entry);
    return { ok: true };
  };

  const clear = () => {
    const entries = readIndex();
    writeIndex([]);
    for (const entry of entries) removeFile(entry);
    return { ok: true, removed: entries.length };
  };

  return { list, save, read, remove, clear, limits };
};

const register = ({ ipcMain, app }) => {
  const store = () => createStore(path.join(app.getPath('userData'), DIR_NAME));
  const guard = (fn) => (_event, payload) => { try { return fn(payload || {}); } catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; } };
  ipcMain.handle('voiceHistory:list', guard(() => { const s = store(); const entries = s.list(); return { ok: true, entries, totalBytes: totalBytes(entries), limits: s.limits }; }));
  ipcMain.handle('voiceHistory:save', guard((payload) => store().save(payload)));
  ipcMain.handle('voiceHistory:read', guard((payload) => store().read(payload.id)));
  ipcMain.handle('voiceHistory:remove', guard((payload) => store().remove(payload.id)));
  ipcMain.handle('voiceHistory:clear', guard(() => store().clear()));
};

module.exports = { createStore, register, MAX_CLIP_BYTES, DIR_NAME };
