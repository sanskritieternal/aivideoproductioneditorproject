/**
 * AI Clipping's bridge to the main process (see clipping-render.js and clipping-drafts.js).
 *
 *   clipping:audioPart     { filePath, start, seconds }                    -> { ok, base64, mimeType } | { ok: false, error }
 *   clipping:preview       { filePath, start, end }                        -> { ok, bytes, mimeType }
 *   clipping:chooseFolder  ()                                              -> { ok, folder } | { ok: false, canceled }
 *   clipping:export        { jobId, filePath, folder, name, job }          -> { ok, path, seconds } | { ok: false, canceled?, error? }
 *   clipping:cancel        { jobId }
 *   clipping:drafts        { action: 'list' | 'save' | 'read' | 'remove', id?, draft? }
 *   clipping:progress      (main -> page) { jobId, fraction }
 *
 * The page can only save into a folder the user picked in this session, and a file that is already there is never replaced (reel-ipc.js, batchTarget).
 */

const fs = require('fs');
const path = require('path');
const { audioPart, previewPart, renderClip } = require('./clipping-render');
const { createStore, DIR_NAME } = require('./clipping-drafts');
const { batchTarget } = require('./reel-ipc');

const register = ({ ipcMain, app, dialog, BrowserWindow, ffmpegPath, assertNotSensitivePath }) => {
  const running = new Map();
  const allowed = new Set();
  let drafts = null;
  const store = () => { drafts ??= createStore(path.join(app.getPath('userData'), DIR_NAME)); return drafts; };
  const guard = (work) => async (event, payload) => {
    try { return await work(payload || {}, event); } catch (error) {
      if (error && error.name === 'AbortError') return { ok: false, canceled: true };
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  };

  ipcMain.handle('clipping:audioPart', guard(async ({ filePath, start, seconds }) => {
    if (assertNotSensitivePath && filePath) await assertNotSensitivePath(filePath);
    return audioPart({ ffmpegPath, filePath, start, seconds });
  }));
  ipcMain.handle('clipping:preview', guard(async ({ filePath, start, end }) => {
    if (assertNotSensitivePath && filePath) await assertNotSensitivePath(filePath);
    return previewPart({ ffmpegPath, filePath, start, end });
  }));

  ipcMain.handle('clipping:chooseFolder', guard(async (_payload, event) => {
    // The native dialog cannot be driven by a test: a packaged test copy may name the folder, as the Reel Maker does.
    const testDir = process.env.STUDIO_PACKAGED_TEST === '1' ? process.env.STUDIO_TEST_REEL_DIR : '';
    let folder = '';
    if (testDir && path.isAbsolute(testDir)) { fs.mkdirSync(testDir, { recursive: true }); folder = testDir; } else {
      const picked = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender) || undefined, { title: 'Folder for the clips', defaultPath: app.getPath('videos'), properties: ['openDirectory', 'createDirectory'] });
      if (picked.canceled || !picked.filePaths || !picked.filePaths[0]) return { ok: false, canceled: true };
      folder = picked.filePaths[0];
    }
    allowed.add(folder);
    return { ok: true, folder };
  }));

  ipcMain.handle('clipping:export', guard(async ({ jobId, filePath, folder, name, job }, event) => {
    const id = String(jobId || '');
    if (!id || running.has(id)) return { ok: false, error: 'This clip is already being exported.' };
    const outPath = batchTarget({ dir: folder, allowed, name });
    const controller = new AbortController();
    running.set(id, controller);
    try {
      return await renderClip({ ffmpegPath, filePath, job, outPath, signal: controller.signal, onProgress: (fraction) => { try { event.sender.send('clipping:progress', { jobId: id, fraction }); } catch { /* window closed */ } } });
    } finally { running.delete(id); }
  }));

  ipcMain.handle('clipping:cancel', guard(({ jobId }) => { const controller = running.get(String(jobId)); if (controller) controller.abort(); return { ok: Boolean(controller) }; }));

  ipcMain.handle('clipping:drafts', guard(({ action, id, draft }) => {
    if (action === 'list') return { ok: true, drafts: store().list() };
    if (action === 'save') return store().save(draft);
    if (action === 'read') return store().read(id);
    if (action === 'remove') return store().remove(id);
    return { ok: false, error: 'Unknown request.' };
  }));
};

module.exports = { register };
