/**
 * The promo page's bridge to the main process: the page sends the template, what the user typed, the pictures and (optionally) the voice-over,
 * the caption look and a music file as bytes; the main process checks them, asks where to save (or uses the test folder in a packaged test),
 * renders with ffmpeg (electron/promo-render.js) and reports progress.
 *
 *   promo:render  { jobId, template, values, images: { [fieldId]: Uint8Array }, audio?: { track, clipBytes[], music?: { bytes, mime, level }, captionStyleId? }, suggestedName }
 *                 -> { ok, path, seconds, captions, sound } | { ok:false, canceled?, error? }
 *   promo:cancel  { jobId }
 *   promo:progress (main -> page)  { jobId, fraction }
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { renderPromo, checkPromoRequest } = require('./promo-render');
const { chooseOutput } = require('./reel-ipc');
const { CAPTION_STYLES } = require('../src/captionStyles/captionStyles.ts');

const MAX_IMAGE_BYTES = 40 * 1024 * 1024;
const MAX_SOUND_BYTES = 400 * 1024 * 1024;
const AUDIO_EXTENSIONS = { 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a', 'audio/aac': '.aac', 'audio/flac': '.flac' };

const toBuffer = (bytes) => {
  if (!bytes) return null;
  if (Buffer.isBuffer(bytes)) return bytes;
  if (bytes instanceof Uint8Array) return Buffer.from(bytes);
  if (bytes instanceof ArrayBuffer) return Buffer.from(new Uint8Array(bytes));
  if (bytes.type === 'Buffer' && Array.isArray(bytes.data)) return Buffer.from(bytes.data);
  return null;
};

/**
 * Writes the voice clips and the music into `dir` and returns what renderPromo takes as `audio`, with absolute file paths. Pure of Electron, so it
 * runs under node's test runner. Anything not as expected is an error with a reason, before anything is rendered.
 */
const preparePromoAudio = (audio, dir) => {
  if (!audio) return undefined;
  const result = {};
  let total = 0;
  const track = audio.track;
  if (track && Array.isArray(track.clips) && track.clips.length) {
    if (!Array.isArray(track.lines) || !Array.isArray(track.words) || !(track.totalSeconds > 0)) throw new Error('The voice-over is not complete. Record the voice again.');
    const clipBytes = Array.isArray(audio.clipBytes) ? audio.clipBytes : [];
    if (clipBytes.length !== track.clips.length) throw new Error('The voice clips do not match the lines.');
    const clips = track.clips.map((clip, i) => {
      const buffer = toBuffer(clipBytes[i]);
      if (!buffer || !buffer.length) throw new Error(`Voice line ${i + 1} has no sound.`);
      total += buffer.length;
      const file = path.join(dir, `line-${String(i).padStart(3, '0')}${AUDIO_EXTENSIONS[String(clip.mime || '').toLowerCase()] || '.mp3'}`);
      fs.writeFileSync(file, buffer);
      return { ...clip, url: file };
    });
    result.track = { ...track, clips };
  }
  if (audio.music && audio.music.bytes) {
    const buffer = toBuffer(audio.music.bytes);
    if (!buffer || !buffer.length) throw new Error('The music file is empty.');
    total += buffer.length;
    const file = path.join(dir, `music${AUDIO_EXTENSIONS[String(audio.music.mime || '').toLowerCase()] || '.mp3'}`);
    fs.writeFileSync(file, buffer);
    result.music = { url: file, level: Number.isFinite(audio.music.level) ? audio.music.level : undefined };
  }
  if (total > MAX_SOUND_BYTES) throw new Error('The sound files are too big for one promo.');
  // The caption look is one of the known ones; the captions need the voice's word times, so they are only made with a voice-over.
  if (audio.captionStyleId) {
    if (!CAPTION_STYLES.some((style) => style.id === audio.captionStyleId)) throw new Error('That caption look is not known.');
    if (result.track) result.captionStyleId = audio.captionStyleId;
  }
  return result;
};

const registerPromoIpc = ({ ipcMain, app, dialog, BrowserWindow }) => {
  const running = new Map();

  ipcMain.handle('promo:render', async (event, payload) => {
    const jobId = String((payload && payload.jobId) || Date.now());
    if (running.has(jobId)) return { ok: false, error: 'This promo is already rendering.' };
    const controller = new AbortController();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'promo-job-'));
    try {
      const values = payload && typeof payload.values === 'object' && payload.values ? Object.fromEntries(Object.entries(payload.values).map(([k, v]) => [k, String(v ?? '')])) : {};
      const images = {};
      for (const [id, bytes] of Object.entries((payload && payload.images) || {})) {
        if (!bytes || !bytes.length) continue;
        if (bytes.length > MAX_IMAGE_BYTES) throw new Error(`The picture for "${id}" is too large (at most ${Math.round(MAX_IMAGE_BYTES / 1048576)} MB).`);
        images[id] = bytes;
      }
      // Checked before anything is asked or written: a wrong template or unreadable text stops here with its reason.
      checkPromoRequest({ template: payload && payload.template, values, outPath: path.join(app.getPath('temp'), 'check.mp4') });
      const audio = preparePromoAudio(payload.audio, dir);
      const win = BrowserWindow.fromWebContents(event.sender);
      const save = await chooseOutput({ win, dialog, app, name: payload.suggestedName || payload.template.name });
      if (save.canceled || !save.filePath) return { ok: false, canceled: true };
      running.set(jobId, controller);
      // Render beside the target under another name and move it into place when it is whole, so a cancel or a failure never replaces a good file.
      const partial = `${save.filePath}.rendering.mp4`;
      try {
        const result = await renderPromo({
          template: payload.template, values, images, audio, outPath: partial, signal: controller.signal,
          onProgress: (fraction) => { try { event.sender.send('promo:progress', { jobId, fraction }); } catch { /* window closed */ } },
        });
        fs.renameSync(partial, save.filePath);
        return { ok: true, path: save.filePath, seconds: result.seconds, captions: result.captions, sound: result.sound };
      } catch (error) {
        try { fs.rmSync(partial, { force: true }); } catch { /* left for the system */ }
        throw error;
      }
    } catch (error) {
      if (error && error.name === 'AbortError') return { ok: false, canceled: true };
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    } finally {
      running.delete(jobId);
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* left for the system */ }
    }
  });

  ipcMain.handle('promo:cancel', async (_event, payload) => {
    const controller = running.get(String(payload && payload.jobId));
    if (controller) controller.abort();
    return { ok: true };
  });
};

module.exports = { registerPromoIpc, preparePromoAudio };
