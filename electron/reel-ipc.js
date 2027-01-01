/**
 * Reel Maker's bridge to the main process: the page sends the timed lines, the voice clips as bytes and an optional music file;
 * the main process writes them to a temp folder, asks where to save, renders with ffmpeg (electron/reel-render.js) and reports progress.
 *
 *   reel:render  { jobId, track, clipBytes[], music?: { bytes, level? }, look, rtl, captionStyleId, suggestedName, animation?: 'synced' | 'classic', visuals?: [{ id, kind, label, line, word, bytes? }] } -> { ok, path, seconds, captions } | { ok:false, canceled? , error? }
 *   reel:cancel  { jobId }
 *   reel:progress (main -> page)  { jobId, fraction }
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { renderReel } = require('./reel-render');
const { buildPresenterAudio } = require('./reel-presenter');
const { buildStage, animationOf } = require('./reel-visuals');
const { PRESENTER_CORNERS, PRESENTER_SIZES, PRESENTER_SHAPES } = require('../src/reel/presenter.ts');
const { DATA_LOOKS } = require('../src/reel/looks/dataLooks.ts');
const { REEL_FORMATS } = require('../src/reel/reelTypes.ts');

const LOOK_IDS = ['paper-notes', 'bold-type', ...DATA_LOOKS.map((look) => look.id)];
const FORMATS = REEL_FORMATS;

/** The picture choices of a render request, checked: a known look, a #RRGGBB brand colour, a known shape (size). Anything else falls back. */
const pictureOptions = (payload) => ({
  look: LOOK_IDS.includes(payload.look) ? payload.look : 'paper-notes',
  brand: /^#[0-9a-f]{6}$/i.test(String(payload.brand || '')) ? payload.brand : undefined,
  ...(Object.prototype.hasOwnProperty.call(FORMATS, payload.format) ? { width: FORMATS[payload.format].width, height: FORMATS[payload.format].height } : {}),
});

/**
 * A batch saves into a folder the user picked in this session (reel:chooseFolder), never a path the page names: the page can only
 * ask for a folder it was given. The file is named after the product and never replaces a file that is already there.
 */
const batchTarget = ({ dir, allowed, name }) => {
  if (!dir || !allowed.has(dir)) throw new Error('Choose the folder for the videos first.');
  const base = safeName(name);
  let file = path.join(dir, `${base}.mp4`);
  for (let n = 2; fs.existsSync(file); n += 1) file = path.join(dir, `${base} (${n}).mp4`);
  return file;
};

const MAX_JOB_BYTES = 400 * 1024 * 1024;
const MAX_PRESENTER_BYTES = 150 * 1024 * 1024;
const AUDIO_EXTENSIONS = { 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a', 'audio/aac': '.aac' };

const toBuffer = (bytes) => {
  if (Buffer.isBuffer(bytes)) return bytes;
  if (bytes instanceof Uint8Array) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes && bytes.type === 'Buffer' && Array.isArray(bytes.data)) return Buffer.from(bytes.data);
  return null;
};

const safeName = (name) => String(name || 'reel').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'reel';

/**
 * Writes the voice clips and the music into `dir` and returns the track and music with absolute file paths.
 * Pure of Electron, so it runs under node's test runner.
 */
const prepareReelJob = (payload, dir) => {
  const track = payload && payload.track;
  if (!track || !Array.isArray(track.clips) || !Array.isArray(track.lines) || !track.lines.length) throw new Error('The reel has no lines.');
  const clipBytes = Array.isArray(payload.clipBytes) ? payload.clipBytes : [];
  if (clipBytes.length !== track.clips.length) throw new Error('The voice clips do not match the lines.');
  let total = 0;
  const clips = track.clips.map((clip, i) => {
    const buffer = toBuffer(clipBytes[i]);
    if (!buffer || !buffer.length) throw new Error(`Line ${i + 1} has no sound.`);
    total += buffer.length;
    const ext = AUDIO_EXTENSIONS[String(clip.mime || '').toLowerCase()] || '.mp3';
    const file = path.join(dir, `line-${String(i).padStart(3, '0')}${ext}`);
    fs.writeFileSync(file, buffer);
    return { ...clip, url: file };
  });
  let music;
  if (payload.music && payload.music.bytes) {
    const buffer = toBuffer(payload.music.bytes);
    if (!buffer || !buffer.length) throw new Error('The music file is empty.');
    total += buffer.length;
    const file = path.join(dir, `music${AUDIO_EXTENSIONS[String(payload.music.mime || '').toLowerCase()] || '.mp3'}`);
    fs.writeFileSync(file, buffer);
    music = { url: file, level: payload.music.level };
  }
  let presenter;
  if (payload.presenter && payload.presenter.bytes) {
    const buffer = toBuffer(payload.presenter.bytes);
    if (!buffer || !buffer.length) throw new Error('The presenter video is empty.');
    if (buffer.length > MAX_PRESENTER_BYTES) throw new Error('The presenter video is too big.');
    const file = path.join(dir, 'presenter.mp4');
    fs.writeFileSync(file, buffer);
    const given = payload.presenter;
    // Only the known choices are used; anything else falls back to the default.
    presenter = {
      file,
      size: PRESENTER_SIZES.includes(given.size) ? given.size : 'medium',
      corner: PRESENTER_CORNERS.includes(given.corner) ? given.corner : 'bottom-right',
      shape: PRESENTER_SHAPES.includes(given.shape) ? given.shape : 'circle',
    };
  }
  if (total > MAX_JOB_BYTES) throw new Error('The sound files are too big for one reel.');
  return { track: { ...track, clips }, music, presenter };
};


/**
 * Where the reel is saved. The native save dialog cannot be driven by a test, so a packaged test copy (STUDIO_PACKAGED_TEST=1) may name a
 * folder in STUDIO_TEST_REEL_DIR and skip the dialog; a normal run always asks.
 */
const chooseOutput = async ({ win, dialog, app, name }) => {
  const file = `${safeName(name)}.mp4`;
  const testDir = process.env.STUDIO_PACKAGED_TEST === '1' ? process.env.STUDIO_TEST_REEL_DIR : '';
  if (testDir && path.isAbsolute(testDir)) {
    fs.mkdirSync(testDir, { recursive: true });
    return { canceled: false, filePath: path.join(testDir, file) };
  }
  return dialog.showSaveDialog(win || undefined, { title: 'Save the reel', defaultPath: path.join(app.getPath('videos'), file), filters: [{ name: 'MP4 video', extensions: ['mp4'] }] });
};

const registerReelIpc = ({ ipcMain, app, dialog, BrowserWindow }) => {
  const running = new Map();
  const allowedFolders = new Set();

  ipcMain.handle('reel:chooseFolder', async (event) => {
    try {
      const testDir = process.env.STUDIO_PACKAGED_TEST === '1' ? process.env.STUDIO_TEST_REEL_DIR : '';
      let folder = '';
      if (testDir && path.isAbsolute(testDir)) { fs.mkdirSync(testDir, { recursive: true }); folder = testDir; }
      else {
        const win = BrowserWindow.fromWebContents(event.sender);
        const picked = await dialog.showOpenDialog(win || undefined, { title: 'Folder for the videos', defaultPath: app.getPath('videos'), properties: ['openDirectory', 'createDirectory'] });
        if (picked.canceled || !picked.filePaths || !picked.filePaths[0]) return { ok: false, canceled: true };
        folder = picked.filePaths[0];
      }
      allowedFolders.add(folder);
      return { ok: true, folder };
    } catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
  });

  ipcMain.handle('reel:cancel', (_event, payload) => {
    const controller = running.get(payload && payload.jobId);
    if (controller) controller.abort();
    return { ok: !!controller };
  });

  // The voice alone as one audio file, for the presenter provider. Same clips and offsets as the reel's own sound.
  ipcMain.handle('reel:presenterAudio', async (_event, payload) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-presenter-'));
    try {
      const prepared = prepareReelJob({ ...payload, music: undefined, presenter: undefined }, dir);
      const made = await buildPresenterAudio({ track: prepared.track, outPath: path.join(dir, 'presenter-audio.wav') });
      return { ok: true, bytes: fs.readFileSync(made.path), mimeType: 'audio/wav', seconds: made.seconds };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    } finally {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* left for the system */ }
    }
  });

  ipcMain.handle('reel:render', async (event, payload) => {
    const jobId = String((payload && payload.jobId) || Date.now());
    if (running.has(jobId)) return { ok: false, error: 'This reel is already rendering.' };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-job-'));
    const controller = new AbortController();
    let partial = null;
    try {
      const prepared = prepareReelJob(payload, dir);
      // Pictures and word cards are checked and decoded before the save dialog, so a bad picture is named at once.
      const animation = animationOf(payload.animation);
      const visuals = await buildStage({ visuals: payload.visuals, track: prepared.track, animation });
      const win = BrowserWindow.fromWebContents(event.sender);
      const save = payload.outDir ? { canceled: false, filePath: batchTarget({ dir: payload.outDir, allowed: allowedFolders, name: payload.suggestedName }) } : await chooseOutput({ win, dialog, app, name: payload.suggestedName });
      if (save.canceled || !save.filePath) return { ok: false, canceled: true };
      running.set(jobId, controller);
      // Render beside the target under another name and move it into place when it is whole, so a cancel or a failure
      // never replaces a good file that was already there.
      partial = `${save.filePath}.rendering.mp4`;
      const result = await renderReel({
        track: prepared.track,
        ...pictureOptions(payload),
        rtl: !!payload.rtl,
        music: prepared.music,
        presenter: prepared.presenter,
        animation,
        visuals,
        captionStyleId: typeof payload.captionStyleId === 'string' ? payload.captionStyleId : null,
        outPath: partial,
        signal: controller.signal,
        onProgress: (fraction) => { try { event.sender.send('reel:progress', { jobId, fraction }); } catch { /* window closed */ } },
      });
      fs.renameSync(partial, save.filePath);
      partial = null;
      return { ok: true, path: save.filePath, seconds: result.seconds, captions: result.captions };
    } catch (error) {
      if (error && error.name === 'AbortError') return { ok: false, canceled: true };
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    } finally {
      running.delete(jobId);
      if (partial) { try { fs.rmSync(partial, { force: true }); } catch { /* left for the system */ } }
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* left for the system */ }
    }
  });
};

module.exports = { batchTarget, pictureOptions, registerReelIpc, prepareReelJob, safeName, chooseOutput };
