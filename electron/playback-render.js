/**
 * Render cache, stage 4 (plan 89): turns the frames the page draws into one H.264 file of the cache folder.
 *
 * The page draws a section of the timeline frame by frame with the same drawing code as the monitor (src/playback/compositor.ts),
 * turns each frame into a JPEG and sends it here. This file pipes the pictures into the bundled ffmpeg, which writes the ".part" file
 * that playback-cache.js then commits under the section's content key.
 *
 *   playbackRender:start  ({ key, width, height, fps, seconds }) -> { id }   starts ffmpeg; checks free space; keeps the machine awake
 *   playbackRender:frame  ({ id, data })                         -> { frames }  one JPEG (Buffer / Uint8Array / ArrayBuffer)
 *   playbackRender:finish ({ id })                               -> { bytes, removed }  ends ffmpeg, commits the file
 *   playbackRender:cancel ({ id })                               -> { cancelled }  kills ffmpeg, removes the part file
 *
 * A render that gets no frame for two minutes is cancelled by itself. Export never reads these files.
 */

const fs = require('fs');
const { spawn } = require('child_process');
const cache = require('./playback-cache');

const MB = 1024 * 1024;
const IDLE_MS = 120000;
const MAX_FRAME_BYTES = 64 * MB;
const MAX_SESSIONS = 4;

const resolveFfmpegPath = () => {
  try {
    const found = require('ffmpeg-static');
    return found ? found.replace('app.asar', 'app.asar.unpacked') : 'ffmpeg';
  } catch {
    return 'ffmpeg';
  }
};

const evenSize = (value, fallback) => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 16) return fallback;
  return Math.min(8192, n - (n % 2));
};

/** The ffmpeg arguments: JPEG pictures on stdin, H.264 in an MP4 file out. No sound (sound stays live in the monitor). */
const buildRenderArgs = ({ width, height, fps, outPath }) => {
  const rate = Number.isFinite(Number(fps)) && Number(fps) > 0 ? Number(fps) : 30;
  const w = evenSize(width, 1280);
  const h = evenSize(height, 720);
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(rate), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-an',
    // The JPEG pictures are BT.601 full range; the file is BT.709 limited range and says so, so a player shows the colours of the live picture.
    '-vf', `scale=${w}:${h}:flags=bicubic:in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-g', String(Math.max(1, Math.round(rate))),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-movflags', '+faststart',
    '-f', 'mp4', outPath,
  ];
};

/** A generous guess of the finished file's size: a cached section is H.264 at crf 18, so about 40 megabits a second at 1080p at most. */
const estimateRenderBytes = ({ width, height, fps, seconds }) => {
  const pixels = Math.max(1, (Number(width) || 1280) * (Number(height) || 720));
  const bitsPerSecond = Math.min(80e6, (pixels / (1920 * 1080)) * 40e6 * Math.max(0.5, (Number(fps) || 30) / 30));
  return Math.ceil((bitsPerSecond / 8) * Math.max(0, Number(seconds) || 0));
};

const toBuffer = (data) => {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  throw new Error('The frame is not a picture.');
};

/**
 * Registers the render handlers. `batchGuard` (electron/batch-guard.js) keeps the machine awake while a render runs and reports free space;
 * both are optional so the module runs under node's test runner.
 */
const registerPlaybackRender = ({ ipcMain, getDir, getLimitBytes = () => cache.DEFAULT_LIMIT_BYTES, batchGuard = null, ffmpegPath = resolveFfmpegPath(), idleMs = IDLE_MS }) => {
  const sessions = new Map();
  let nextId = 1;

  const wrap = (fn) => async (_event, args) => {
    try { return { ok: true, ...(await fn(args || {})) }; } catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
  };

  const drop = (session) => {
    clearTimeout(session.timer);
    sessions.delete(session.id);
    if (batchGuard) { try { batchGuard.release(); } catch { /* ignore */ } }
  };

  const removeFileWhenFree = (file, ended, tries = 20) => {
    const attempt = (left) => {
      try { fs.unlinkSync(file); } catch (error) {
        if (error && error.code === 'ENOENT') return;
        if (left > 0) setTimeout(() => attempt(left - 1), 100);
      }
    };
    Promise.resolve(ended).then(() => attempt(tries), () => attempt(tries));
  };

  const abort = (session, reason) => {
    if (session.closed) return;
    session.closed = true;
    session.error = session.error || reason;
    try { session.child.stdin.destroy(); } catch { /* ignore */ }
    try { session.child.kill('SIGKILL'); } catch { /* ignore */ }
    // On Windows the file stays locked until ffmpeg has really ended: remove it after the process is gone, and try again if it is still busy.
    removeFileWhenFree(session.partPath, session.exited);
    drop(session);
  };

  const touch = (session) => {
    clearTimeout(session.timer);
    session.timer = setTimeout(() => abort(session, 'The render stopped because no picture arrived for two minutes.'), idleMs);
    if (typeof session.timer.unref === 'function') session.timer.unref();
  };

  const find = (id) => {
    const session = sessions.get(id);
    if (!session) throw new Error('No such render (it was cancelled or ended).');
    if (session.error) throw new Error(session.error);
    return session;
  };

  ipcMain.handle('playbackRender:start', wrap(async ({ key, width, height, fps, seconds }) => {
    if (sessions.size >= MAX_SESSIONS) {
      throw new Error(`Too many active renders (max ${MAX_SESSIONS}). Cancel or wait for one to finish.`);
    }
    const dir = cache.ensureDir(getDir());
    if (!cache.isKey(key)) throw new Error('Not a render cache key.');
    if (batchGuard && typeof batchGuard.freeSpace === 'function') {
      const space = await batchGuard.freeSpace(dir);
      const needed = Math.ceil(estimateRenderBytes({ width, height, fps, seconds }) * 1.2 + 100 * MB);
      if (space && space.ok && Number.isFinite(space.freeBytes) && space.freeBytes < needed) {
        throw new Error(`Not enough free space to render this section: about ${Math.ceil(needed / MB)} MB is needed and ${Math.ceil(space.freeBytes / MB)} MB is free.`);
      }
    }
    const partPath = cache.partPath(dir, key);
    try { fs.unlinkSync(partPath); } catch { /* none */ }
    const child = spawn(ffmpegPath, buildRenderArgs({ width, height, fps, outPath: partPath }), { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    const session = { id: `r${nextId++}`, key, partPath, child, frames: 0, closed: false, error: '', stderr: '', exited: null, timer: null };
    session.exited = new Promise((resolve) => {
      child.on('error', (error) => { session.error = session.error || `ffmpeg could not start: ${error.message}`; resolve(-1); });
      child.on('close', (code) => resolve(code));
    });
    child.stderr.on('data', (chunk) => { session.stderr = (session.stderr + chunk.toString()).slice(-2000); });
    child.stdin.on('error', () => { /* ffmpeg ended early: reported by finish */ });
    sessions.set(session.id, session);
    if (batchGuard) { try { batchGuard.acquire(); } catch { /* ignore */ } }
    touch(session);
    return { id: session.id };
  }));

  ipcMain.handle('playbackRender:frame', wrap(async ({ id, data }) => {
    const session = find(id);
    const buffer = toBuffer(data);
    if (buffer.length === 0 || buffer.length > MAX_FRAME_BYTES) throw new Error('The frame has a wrong size.');
    touch(session);
    if (!session.child.stdin.write(buffer)) {
      await new Promise((resolve) => {
        const done = () => { session.child.stdin.off('drain', done); session.child.stdin.off('close', done); resolve(); };
        session.child.stdin.once('drain', done);
        session.child.stdin.once('close', done);
      });
    }
    session.frames += 1;
    return { frames: session.frames };
  }));

  ipcMain.handle('playbackRender:finish', wrap(async ({ id }) => {
    const session = find(id);
    clearTimeout(session.timer);
    if (session.frames === 0) { abort(session, 'No picture was sent.'); throw new Error('No picture was sent.'); }
    session.child.stdin.end();
    const code = await session.exited;
    session.closed = true;
    const stderr = session.stderr.trim();
    drop(session);
    if (code !== 0) {
      try { fs.unlinkSync(session.partPath); } catch { /* not there */ }
      throw new Error(session.error || `ffmpeg stopped with code ${code}. ${stderr}`.trim());
    }
    const done = cache.commitFile(getDir(), session.key, getLimitBytes());
    return { key: session.key, frames: session.frames, bytes: done.bytes, removed: done.removed };
  }));

  ipcMain.handle('playbackRender:cancel', wrap(async ({ id }) => {
    const session = sessions.get(id);
    if (!session) return { cancelled: false };
    abort(session, 'Cancelled.');
    return { cancelled: true };
  }));

  return { sessions, cancelAll: () => { for (const session of Array.from(sessions.values())) abort(session, 'Cancelled.'); } };
};

module.exports = { buildRenderArgs, estimateRenderBytes, evenSize, registerPlaybackRender, resolveFfmpegPath };
