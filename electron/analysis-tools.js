/**
 * The main-process half of the analysis tools (APP-158, plan 38): reading and checking pictures, and reading a local video with ffmpeg.
 *
 *   analysisTools:pickPictures   { mode: 'files' | 'folder' }                     -> { canceled } | { folder?, files: [{ name, path, size, ok, reason?, mimeType?, base64? }], more }
 *   analysisTools:checkPictures  { items: [{ name, bytes }] }                      -> [{ name, ok, reason?, mimeType?, size }]
 *   analysisTools:pickVideo      {}                                                -> { canceled } | { path, name, size }
 *   analysisTools:probeVideo     { filePath }                                      -> { ok, duration, width, height, fps } | { ok: false, error }
 *   analysisTools:extractFrames  { filePath, times: number[], maxWidth? }          -> { ok, frames: [{ time, mimeType, base64 }], failed: [{ time, error }] }
 *   analysisTools:detectCuts     { filePath, threshold?, jobId? }                  -> { ok, duration, cuts: number[] } | { ok: false, canceled?, error? }
 *   analysisTools:cancel         { jobId }
 *
 * Every picture goes through electron/picture-check.js before anything else touches it (APP-231 / APP-232: a damaged PNG, JPEG or WebP
 * can crash a decoder); nothing here decodes a picture, the check is what keeps a bad file from being sent on to a model.
 * The video is read by ffmpeg only; nothing is uploaded from here. The pure parts (the file rules, the ffmpeg arguments, the reading of
 * ffmpeg's output) are exported so they run under node's test runner without Electron.
 */

const fs = require('fs');
const path = require('path');
const { shownVideoSize } = require('./video-size');
const { spawn: nodeSpawn } = require('child_process');
const { checkPicture } = require('./picture-check');
const { localOnlyInputs } = require('./ffmpeg-protocols');

const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp)$/i;
const VIDEO_EXTENSIONS = /\.(mp4|m4v|mov|mkv|webm|avi|mpe?g|wmv|flv|ts|mts|m2ts|3gp|ogv)$/i;
const MAX_IMAGES = 200;
const MAX_IMAGE_BYTES = 40 * 1024 * 1024;
const MAX_VIDEO_BYTES = 8 * 1024 * 1024 * 1024;
const MAX_FRAMES = 12;
const FRAME_TIMEOUT_MS = 60000;
const CUT_TIMEOUT_MS = 15 * 60 * 1000;
const MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };

const toBuffer = (bytes) => {
  if (!bytes) return null;
  if (Buffer.isBuffer(bytes)) return bytes;
  if (bytes instanceof Uint8Array) return Buffer.from(bytes);
  if (bytes instanceof ArrayBuffer) return Buffer.from(new Uint8Array(bytes));
  if (bytes.type === 'Buffer' && Array.isArray(bytes.data)) return Buffer.from(bytes.data);
  return null;
};

/** The verdict for one picture's bytes. A reason is a short phrase for a sentence such as "It could not be read (it is cut short)". */
const checkPictureBytes = (name, bytes) => {
  const buffer = toBuffer(bytes);
  if (!buffer) return { name, ok: false, reason: 'no data arrived', size: 0 };
  if (buffer.length > MAX_IMAGE_BYTES) return { name, ok: false, reason: `larger than ${Math.round(MAX_IMAGE_BYTES / 1048576)} MB`, size: buffer.length };
  const verdict = checkPicture(buffer);
  if (!verdict.ok) return { name, ok: false, reason: verdict.reason, size: buffer.length };
  return { name, ok: true, mimeType: MIME[verdict.kind] || 'image/png', size: buffer.length };
};

/** One file on disk: read, checked and (when whole) returned as base64 for the page to send on. */
const readPictureFile = (filePath) => {
  const name = path.basename(filePath);
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return { name, path: filePath, size: 0, ok: false, reason: 'it is not a file' };
    if (stat.size > MAX_IMAGE_BYTES) return { name, path: filePath, size: stat.size, ok: false, reason: `larger than ${Math.round(MAX_IMAGE_BYTES / 1048576)} MB` };
    const bytes = fs.readFileSync(filePath);
    const verdict = checkPictureBytes(name, bytes);
    return verdict.ok
      ? { name, path: filePath, size: bytes.length, ok: true, mimeType: verdict.mimeType, base64: bytes.toString('base64') }
      : { name, path: filePath, size: bytes.length, ok: false, reason: verdict.reason };
  } catch (error) {
    return { name, path: filePath, size: 0, ok: false, reason: error && error.code === 'ENOENT' ? 'the file is gone' : 'it could not be opened' };
  }
};

/** PNG, JPEG and WebP files directly inside a folder (not its subfolders), by name, with how many were left out past the cap. */
const listPictureFolder = (folder) => {
  const names = fs.readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && IMAGE_EXTENSIONS.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  return { paths: names.slice(0, MAX_IMAGES).map((name) => path.join(folder, name)), more: Math.max(0, names.length - MAX_IMAGES) };
};

// ---------------------------------------------------------------------------
// ffmpeg

/** A path the page may ask ffmpeg to read: a real video file with a video extension. Throws a sentence. */
const assertVideoFile = (filePath) => {
  if (typeof filePath !== 'string' || !path.isAbsolute(filePath)) throw new Error('Choose the video file again.');
  if (!VIDEO_EXTENSIONS.test(filePath)) throw new Error('That file is not a video (mp4, mov, mkv, webm, avi and similar).');
  let stat;
  try { stat = fs.statSync(filePath); } catch { throw new Error('The video file is gone or cannot be opened.'); }
  if (!stat.isFile()) throw new Error('That is not a file.');
  if (stat.size > MAX_VIDEO_BYTES) throw new Error('The video is larger than 8 GB.');
  return stat;
};

const parseClock = (text) => {
  const match = /(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(text || '');
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : NaN;
};

/** The duration, picture size (as it is shown) and frame rate from the text `ffmpeg -i file` prints (it exits with an error after printing it). */
const parseProbe = (stderr) => {
  const text = String(stderr || '');
  const duration = parseClock((/Duration:\s*([0-9:.]+)/.exec(text) || [])[1]);
  const video = /Stream #[^\n]*Video:[^\n]*/.exec(text);
  if (!video) return { ok: false, error: 'The file has no picture track.' };
  const size = shownVideoSize(text);
  const fps = /(\d+(?:\.\d+)?)\s*fps/.exec(video[0]);
  if (!Number.isFinite(duration) || duration <= 0) return { ok: false, error: 'The length of the video could not be read.' };
  return { ok: true, duration: Math.round(duration * 1000) / 1000, width: size ? size.width : 0, height: size ? size.height : 0, fps: fps ? Number(fps[1]) : 0 };
};

/** Cut times from the showinfo lines of the scene-change filter. */
const parseCutTimes = (stderr) => {
  const times = [];
  for (const line of String(stderr || '').split(/\r?\n/)) {
    if (!/showinfo/.test(line)) continue;
    const match = /pts_time:\s*([0-9]+(?:\.[0-9]+)?)/.exec(line);
    if (match) times.push(Math.round(Number(match[1]) * 1000) / 1000);
  }
  return [...new Set(times)].sort((a, b) => a - b);
};

const clampNumber = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const buildFrameArgs = (filePath, time, maxWidth) => [
  '-hide_banner', '-loglevel', 'error', '-ss', String(Math.max(0, time)), '-i', filePath,
  '-frames:v', '1', '-vf', `scale=w='min(${Math.round(maxWidth)},iw)':h=-2`, '-q:v', '3', '-f', 'image2pipe', '-vcodec', 'mjpeg', 'pipe:1',
];

const buildCutArgs = (filePath, threshold) => [
  '-hide_banner', '-nostats', '-i', filePath, '-an', '-sn',
  '-vf', `scale=320:-2,select='gt(scene,${threshold})',showinfo`, '-f', 'null', '-',
];

/** Runs ffmpeg and collects both streams. `signal` is { aborted }; the process is killed when it is raised or the timeout passes. */
const runFfmpeg = ({ ffmpegPath, args, spawn = nodeSpawn, timeoutMs = FRAME_TIMEOUT_MS, onSpawn }) => new Promise((resolve, reject) => {
  let child;
  try { child = spawn(ffmpegPath, localOnlyInputs(args), { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (error) { reject(error); return; }
  if (onSpawn) onSpawn(child);
  const out = [];
  const err = [];
  let errBytes = 0;
  let settled = false;
  const finish = (fn, value) => { if (settled) return; settled = true; clearTimeout(timer); fn(value); };
  const timer = setTimeout(() => { try { child.kill(); } catch { /* already gone */ } finish(reject, new Error('ffmpeg took too long and was stopped.')); }, timeoutMs);
  child.stdout.on('data', (chunk) => out.push(chunk));
  child.stderr.on('data', (chunk) => { errBytes += chunk.length; if (errBytes < 8 * 1024 * 1024) err.push(chunk); });
  child.on('error', (error) => finish(reject, error));
  child.on('close', (code) => finish(resolve, { code, stdout: Buffer.concat(out), stderr: Buffer.concat(err).toString('utf8') }));
});

const probeVideo = async ({ ffmpegPath, filePath, spawn }) => {
  assertVideoFile(filePath);
  const run = await runFfmpeg({ ffmpegPath, args: ['-hide_banner', '-i', filePath], spawn, timeoutMs: 30000 });
  return parseProbe(run.stderr);
};

const extractFrames = async ({ ffmpegPath, filePath, times, maxWidth, spawn }) => {
  assertVideoFile(filePath);
  const list = (Array.isArray(times) ? times : []).filter((time) => Number.isFinite(time) && time >= 0).slice(0, MAX_FRAMES);
  if (list.length === 0) throw new Error('No frame times were given.');
  const width = clampNumber(maxWidth, 160, 1568, 768);
  const frames = [];
  const failed = [];
  for (const time of list) {
    try {
      const run = await runFfmpeg({ ffmpegPath, args: buildFrameArgs(filePath, time, width), spawn });
      if (run.stdout.length < 200) throw new Error(run.stderr.trim().split(/\r?\n/).pop() || 'no picture came out at this time');
      frames.push({ time, mimeType: 'image/jpeg', base64: run.stdout.toString('base64') });
    } catch (error) {
      failed.push({ time, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { ok: frames.length > 0, frames, failed };
};

const detectCuts = async ({ ffmpegPath, filePath, threshold, spawn, onSpawn }) => {
  assertVideoFile(filePath);
  const level = clampNumber(threshold, 0.05, 0.9, 0.3);
  const probe = await probeVideo({ ffmpegPath, filePath, spawn });
  if (!probe.ok) return probe;
  const run = await runFfmpeg({ ffmpegPath, args: buildCutArgs(filePath, level), spawn, timeoutMs: CUT_TIMEOUT_MS, onSpawn });
  if (run.code !== 0) throw new Error(run.stderr.trim().split(/\r?\n/).pop() || 'ffmpeg could not read this video.');
  return { ok: true, duration: probe.duration, cuts: parseCutTimes(run.stderr).filter((time) => time > 0 && time < probe.duration) };
};

// ---------------------------------------------------------------------------
// IPC

/**
 * The native file dialog cannot be driven by a test, so a packaged test copy (STUDIO_PACKAGED_TEST=1) may name what the dialog would return in
 * an environment variable (paths separated by "|") and skip it; a normal run always asks.
 */
const testChoice = (variable) => {
  const value = process.env.STUDIO_PACKAGED_TEST === '1' ? process.env[variable] : '';
  return value ? { canceled: false, filePaths: value.split('|').filter(Boolean) } : null;
};

const register = ({ ipcMain, dialog, BrowserWindow, ffmpegPath, assertNotSensitivePath }) => {
  const jobs = new Map();
  const windowOf = (event) => BrowserWindow.fromWebContents(event.sender) || undefined;

  ipcMain.handle('analysisTools:pickPictures', async (event, payload) => {
    const folderMode = payload && payload.mode === 'folder';
    const result = testChoice('STUDIO_TEST_ANALYSIS_PICTURES') || await dialog.showOpenDialog(windowOf(event), folderMode
      ? { properties: ['openDirectory'] }
      : { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    let paths = result.filePaths;
    let more = 0;
    let folder;
    if (folderMode) {
      folder = result.filePaths[0];
      ({ paths, more } = listPictureFolder(folder));
    } else if (paths.length > MAX_IMAGES) {
      more = paths.length - MAX_IMAGES;
      paths = paths.slice(0, MAX_IMAGES);
    }
    return { folder, files: paths.map(readPictureFile), more };
  });

  ipcMain.handle('analysisTools:checkPictures', async (_event, payload) => {
    const items = Array.isArray(payload && payload.items) ? payload.items.slice(0, MAX_IMAGES + 50) : [];
    return items.map((item) => checkPictureBytes(String((item && item.name) || 'picture'), item && item.bytes));
  });

  ipcMain.handle('analysisTools:pickVideo', async (event) => {
    const result = testChoice('STUDIO_TEST_ANALYSIS_VIDEO') || await dialog.showOpenDialog(windowOf(event), {
      properties: ['openFile'],
      filters: [{ name: 'Video', extensions: ['mp4', 'm4v', 'mov', 'mkv', 'webm', 'avi', 'mpg', 'mpeg', 'wmv', 'flv', 'ts', 'mts', 'm2ts', '3gp', 'ogv'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return { canceled: true };
    const filePath = result.filePaths[0];
    const stat = assertVideoFile(filePath);
    return { path: filePath, name: path.basename(filePath), size: stat.size };
  });

  ipcMain.handle('analysisTools:probeVideo', async (_event, payload) => {
    try {
      const filePath = payload && payload.filePath;
      if (assertNotSensitivePath && filePath) await assertNotSensitivePath(filePath);
      return await probeVideo({ ffmpegPath, filePath });
    }
    catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
  });

  ipcMain.handle('analysisTools:extractFrames', async (_event, payload) => {
    try {
      const filePath = payload && payload.filePath;
      if (assertNotSensitivePath && filePath) await assertNotSensitivePath(filePath);
      return await extractFrames({ ffmpegPath, filePath, times: payload && payload.times, maxWidth: payload && payload.maxWidth });
    }
    catch (error) { return { ok: false, frames: [], failed: [], error: error instanceof Error ? error.message : String(error) }; }
  });

  ipcMain.handle('analysisTools:detectCuts', async (_event, payload) => {
    const jobId = String((payload && payload.jobId) || Date.now());
    const job = { canceled: false, child: null };
    jobs.set(jobId, job);
    try {
      const filePath = payload && payload.filePath;
      if (assertNotSensitivePath && filePath) await assertNotSensitivePath(filePath);
      return await detectCuts({
        ffmpegPath, filePath, threshold: payload && payload.threshold,
        onSpawn: (child) => { job.child = child; if (job.canceled) { try { child.kill(); } catch { /* gone */ } } },
      });
    } catch (error) {
      if (job.canceled) return { ok: false, canceled: true };
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    } finally {
      jobs.delete(jobId);
    }
  });

  ipcMain.handle('analysisTools:cancel', async (_event, payload) => {
    const job = jobs.get(String(payload && payload.jobId));
    if (!job) return { ok: false };
    job.canceled = true;
    if (job.child) { try { job.child.kill(); } catch { /* gone */ } }
    return { ok: true };
  });
};

module.exports = {
  register, testChoice, checkPictureBytes, readPictureFile, listPictureFolder, assertVideoFile,
  parseProbe, parseCutTimes, buildFrameArgs, buildCutArgs, runFfmpeg, probeVideo, extractFrames, detectCuts,
  IMAGE_EXTENSIONS, VIDEO_EXTENSIONS, MAX_IMAGES, MAX_FRAMES,
};
