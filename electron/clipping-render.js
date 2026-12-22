/**
 * AI Clipping (plan 103, ADD-03), the ffmpeg half: the sound of one part of a long video, a finished clip, and a small copy to look at.
 *
 *   audioPart({ filePath, start, seconds })                               -> { ok, base64, mimeType }        mono 16 kHz FLAC
 *   renderClip({ filePath, job, outPath, onProgress?, signal? })          -> { ok, path, seconds }           job: see src/clipping/clipExport.ts
 *   previewPart({ filePath, start, end })                                 -> { ok, bytes, mimeType }
 *
 * The long video is only read from disk, never loaded whole. Every function takes `ffmpegPath`. Pure of Electron, so it runs under node's test runner.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { assertVideoFile } = require('./analysis-tools');
const { captionFontsDir, captionFontEnv } = require('./caption-fonts');
const { captionLineMeasurer } = require('./caption-measure');
const { localOnlyInputs } = require('./ffmpeg-protocols');
const { CAPTION_FONTS_NAME, resolveFfmpegPath } = require('./studio-render');
const { audioPartArgs, checkClipJob, clipArgs, clipCaptions, previewArgs, progressSeconds } = require('../src/clipping/clipExport.ts');

const PART_TIMEOUT_MS = 5 * 60 * 1000;
const CLIP_TIMEOUT_MS = 30 * 60 * 1000;
const CAPTIONS_NAME = 'captions.ass';

const stopped = () => { const error = new Error('Stopped.'); error.name = 'AbortError'; return error; };

const runFfmpeg = ({ ffmpegPath, args, cwd, env, timeoutMs, onLine, signal }) => new Promise((resolve, reject) => {
  if (signal?.aborted) { reject(stopped()); return; }
  const child = spawn(ffmpegPath || resolveFfmpegPath(), localOnlyInputs(args), { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  let rest = '';
  let late = false;
  const kill = () => { try { child.kill('SIGKILL'); } catch { /* already gone */ } };
  const timer = setTimeout(() => { late = true; kill(); }, timeoutMs);
  signal?.addEventListener('abort', kill, { once: true });
  const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', kill); };
  child.stdout.on('data', (chunk) => { const lines = (rest + chunk).split(/\r?\n/); rest = lines.pop(); if (onLine) lines.forEach(onLine); });
  child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-4000); });
  child.on('error', (error) => { done(); reject(error); });
  // 'close' comes after the process has let go of its files, so what it wrote can be moved or deleted then.
  child.on('close', (code) => {
    done();
    if (signal?.aborted) reject(stopped());
    else if (late) reject(new Error('ffmpeg took too long and was stopped.'));
    else if (code === 0) resolve();
    else reject(new Error(/matches no streams/i.test(stderr) && /0:a/.test(stderr) ? 'This video has no sound, so there are no words to work with.' : `ffmpeg could not read this video: ${stderr.trim().split(/\r?\n/).pop() || `code ${code}`}`));
  });
});

const inFolder = async (work) => {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'clipping-'));
  try { return await work(dir); } finally { await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => undefined); }
};

const range = (from, to, most) => {
  const start = Number(from);
  const seconds = Number(to);
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(seconds) || seconds <= 0 || seconds > most) throw new Error('The part of the video is not valid.');
  return { start, seconds };
};

const audioPart = async ({ ffmpegPath, filePath, start, seconds, signal }) => {
  assertVideoFile(filePath);
  const part = range(start, seconds, 1200);
  return inFolder(async (dir) => {
    const file = path.join(dir, 'part.flac');
    await runFfmpeg({ ffmpegPath, args: audioPartArgs(filePath, part.start, part.seconds, file), timeoutMs: PART_TIMEOUT_MS, signal });
    return { ok: true, base64: (await fs.promises.readFile(file)).toString('base64'), mimeType: 'audio/flac' };
  });
};

const previewPart = async ({ ffmpegPath, filePath, start, end, signal }) => {
  assertVideoFile(filePath);
  const part = range(start, end - start, 200);
  return inFolder(async (dir) => {
    const file = path.join(dir, 'preview.mp4');
    await runFfmpeg({ ffmpegPath, args: previewArgs(filePath, part.start, part.start + part.seconds, file), timeoutMs: PART_TIMEOUT_MS, signal });
    return { ok: true, bytes: await fs.promises.readFile(file), mimeType: 'video/mp4' };
  });
};

/** Renders beside the target under another name and moves the file into place when it is whole, so a stop or a failure leaves nothing behind. */
const renderClip = async ({ ffmpegPath, filePath, job: raw, outPath, onProgress, signal }) => {
  assertVideoFile(filePath);
  const job = checkClipJob(raw);
  if (!outPath || !path.isAbsolute(outPath)) throw new Error('The clip needs a place to be saved.');
  if (path.resolve(outPath) === path.resolve(filePath)) throw new Error('The clip cannot replace the video it is cut from.');
  const seconds = job.end - job.start;
  return inFolder(async (dir) => {
    const fonts = job.captions ? captionFontsDir() : null;
    const captions = clipCaptions(job, { bundledFonts: Boolean(fonts), measureLine: captionLineMeasurer() });
    if (captions) {
      await fs.promises.writeFile(path.join(dir, CAPTIONS_NAME), captions, 'utf8');
      if (fonts) await fs.promises.cp(fonts, path.join(dir, CAPTION_FONTS_NAME), { recursive: true });
    }
    const partial = `${outPath}.rendering.mp4`;
    try {
      await runFfmpeg({
        ffmpegPath, cwd: dir, env: captions && fonts ? captionFontEnv(dir) : process.env, timeoutMs: CLIP_TIMEOUT_MS, signal,
        args: clipArgs(filePath, job, partial, captions ? CAPTIONS_NAME : undefined, captions && fonts ? CAPTION_FONTS_NAME : null),
        onLine: (line) => { const at = progressSeconds(line); if (at !== null && onProgress) onProgress(Math.min(1, at / seconds)); },
      });
      if ((await fs.promises.stat(partial)).size < 1000) throw new Error('The video has no picture at that time.');
      await fs.promises.rename(partial, outPath);
    } catch (error) {
      await fs.promises.rm(partial, { force: true }).catch(() => undefined);
      throw error;
    }
    return { ok: true, path: outPath, seconds: Math.round((seconds - 0.01) * 1000) / 1000 };
  });
};

module.exports = { audioPart, previewPart, renderClip };
