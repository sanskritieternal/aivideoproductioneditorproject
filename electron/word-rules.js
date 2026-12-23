/** A copy of the word lists (plan 105) beside the app's other data, so a cleared browser store does not lose them. */
const fs = require('fs');
const path = require('path');

const FILE_NAME = 'word-rules.json';
const MAX_CHARS = 2_000_000;

const readLists = (filePath) => {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed.lists === 'object' && parsed.lists ? parsed.lists : {};
  } catch {
    return {};
  }
};

const writeLists = (filePath, lists) => {
  const body = JSON.stringify({ version: 1, lists: lists && typeof lists === 'object' && !Array.isArray(lists) ? lists : {} }, null, 2);
  if (body.length > MAX_CHARS) throw new Error('The word lists are too large to save.');
  const temp = `${filePath}.tmp`;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(temp, body, 'utf8');
  fs.renameSync(temp, filePath);
};

const register = ({ ipcMain, app }) => {
  const filePath = () => path.join(app.getPath('userData'), FILE_NAME);
  ipcMain.handle('wordRules:load', async () => ({ lists: readLists(filePath()) }));
  ipcMain.handle('wordRules:save', async (_event, payload) => {
    try {
      writeLists(filePath(), payload && payload.lists);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
};

module.exports = { FILE_NAME, readLists, writeLists, register };
