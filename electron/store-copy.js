/**
 * A copy on disk of what the app keeps in its browser databases (APP-1043). The browser can lose a whole database (a full drive
 * did), so every record is also a small JSON file in the app's data folder: store-copies/<database>/<collection>/<hash>.json.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FOLDER = 'store-copies';
const MARKER = 'restoring';
const MAX_CHARS = 200_000_000;
const NAME = /^[a-z0-9][a-z0-9-]{0,60}$/;

const checked = (name) => {
  if (typeof name !== 'string' || !NAME.test(name)) throw new Error('That is not a name the saved copy uses.');
  return name;
};
const fileName = (key) => `${crypto.createHash('sha256').update(String(key)).digest('hex')}.json`;
const recordPath = (root, database, collection, key) => path.join(root, checked(database), checked(collection), fileName(key));

/** Writes one record. The old file stays whole when the new one cannot be written (a full drive). */
const writeRecord = (root, database, collection, key, value) => {
  const file = recordPath(root, database, collection, key);
  const body = JSON.stringify({ key: String(key), value });
  if (body.length > MAX_CHARS) throw new Error('This item is too large to copy.');
  try { if (fs.readFileSync(file, 'utf8') === body) return; } catch { /* Not copied yet. */ }
  const temp = `${file}.tmp`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    fs.writeFileSync(temp, body, 'utf8');
    fs.renameSync(temp, file);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
};

const removeRecord = (root, database, collection, key) => fs.rmSync(recordPath(root, database, collection, key), { force: true });

/** Every record of one database, by collection. A file that cannot be read is left out, not fatal. */
const readDatabase = (root, database) => {
  const folder = path.join(root, checked(database));
  const result = {};
  let collections;
  try { collections = fs.readdirSync(folder, { withFileTypes: true }); } catch { return result; }
  for (const collection of collections) {
    if (!collection.isDirectory() || !NAME.test(collection.name)) continue;
    const records = [];
    for (const name of fs.readdirSync(path.join(folder, collection.name))) {
      if (!name.endsWith('.json')) continue;
      try {
        const record = JSON.parse(fs.readFileSync(path.join(folder, collection.name, name), 'utf8'));
        if (record && typeof record.key === 'string' && record.value !== undefined) records.push({ key: record.key, value: record.value });
      } catch { /* A broken file: the other records still come back. */ }
    }
    result[collection.name] = records;
  }
  return result;
};

/** Set while records are being put back, so a restore that was cut short is finished at the next start. */
const setRestoring = (root, database, on) => {
  const file = path.join(root, checked(database), MARKER);
  if (!on) { fs.rmSync(file, { force: true }); return; }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '', 'utf8');
};
const isRestoring = (root, database) => fs.existsSync(path.join(root, checked(database), MARKER));

const register = ({ ipcMain, app }) => {
  const root = () => path.join(app.getPath('userData'), FOLDER);
  const handle = (channel, work) => ipcMain.handle(channel, async (_event, payload) => {
    try {
      return { ok: true, result: work(payload || {}) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
  handle('storeCopy:write', (p) => writeRecord(root(), p.database, p.collection, p.key, p.value));
  handle('storeCopy:remove', (p) => removeRecord(root(), p.database, p.collection, p.key));
  handle('storeCopy:read', (p) => readDatabase(root(), p.database));
  handle('storeCopy:restoring', (p) => isRestoring(root(), p.database));
  handle('storeCopy:setRestoring', (p) => setRestoring(root(), p.database, Boolean(p.on)));
};

module.exports = { FOLDER, writeRecord, removeRecord, readDatabase, setRestoring, isRestoring, register };
