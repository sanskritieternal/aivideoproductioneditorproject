/**
 * "Edit a moment" (plan 103, ADD-07): cuts the chosen part out of a clip, with a handle on each side, for a video-edit model, and turns the
 * model's answer into a clip that fills exactly the chosen part. The original file is only read. Nothing outside the chosen part is encoded
 * again: on the timeline the parts before and after keep playing from the original file.
 *
 *   momentEdit:cut   { source, start, seconds }                                    -> { ok, bytes, width, height, fps }
 *   momentEdit:fit   { source, edited, start, seconds, lead, sentSeconds, soft }   -> { ok, bytes, frames, fps } | { ok: false, error, wrongLength? }
 *
 * `source` is { filePath } or { bytes, mimeType }. Times are seconds in the original file.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { assertVideoFile, parseProbe, runFfmpeg } = require('./analysis-tools');

const MAX_SECONDS = 30.2;
const MAX_BYTES = 500 * 1024 * 1024;
const TIMEOUT_MS = 15 * 60 * 1000;
/** Frames at each end of the new part in which the picture goes over from the original to the new one. */
const SOFT_FRAMES = 4;

const inFolder = async (tempRoot, work) => {
  const dir = await fs.promises.mkdtemp(path.join(tempRoot, 'moment-edit-'));
  try { return await work(dir); } finally { await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => undefined); }
};
const extensionFor = (mimeType) => (/webm/i.test(String(mimeType)) ? '.webm' : /quicktime/i.test(String(mimeType)) ? '.mov' : /matroska/i.test(String(mimeType)) ? '.mkv' : '.mp4');
const fileOf = async (dir, name, source) => {
  if (source?.filePath) { assertVideoFile(source.filePath); return source.filePath; }
  const bytes = Buffer.from(source?.bytes || []);
  if (!bytes.length) throw new Error('The video is empty.');
  if (bytes.length > MAX_BYTES) throw new Error('The video is too large to work on here (500 MB at most).');
  const file = path.join(dir, `${name}${extensionFor(source.mimeType)}`);
  await fs.promises.writeFile(file, bytes);
  return file;
};
const run = async (ffmpegPath, args) => {
  const done = await runFfmpeg({ ffmpegPath, args: ['-y', '-hide_banner', '-loglevel', 'error', ...args], timeoutMs: TIMEOUT_MS });
  if (done.code !== 0) throw new Error(`ffmpeg stopped: ${done.stderr.trim().split('\n').slice(-2).join(' ')}`);
};
/** Size as it is seen: a phone video that stands upright is saved lying down with a turn mark. */
const probe = async (ffmpegPath, file) => {
  const { stderr } = await runFfmpeg({ ffmpegPath, args: ['-hide_banner', '-i', file], timeoutMs: 30000 });
  const info = parseProbe(stderr);
  if (!info.ok) throw new Error(info.error);
  const turned = /rotation of -?(90|270)(\.\d+)? degrees/.test(stderr);
  return { ...info, fps: info.fps || 24, ...(turned ? { width: info.height, height: info.width } : {}) };
};
const even = (value) => Math.max(2, Math.round(value / 2) * 2);
const checkPart = (start, seconds) => {
  if (!Number.isFinite(start) || start < 0 || !Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_SECONDS) throw new Error('The chosen part is not valid.');
};

/** The part that is sent: good quality, no sound, a size and a frame rate the model takes. */
const cutPart = async ({ ffmpegPath, source, start, seconds, tempRoot = os.tmpdir() }) => {
  checkPart(start, seconds);
  return inFolder(tempRoot, async (dir) => {
    const file = await fileOf(dir, 'in', source);
    const info = await probe(ffmpegPath, file);
    if (!info.width || !info.height) throw new Error('The size of the video could not be read.');
    const shape = info.width / info.height;
    if (shape < 0.4 || shape > 2.5) throw new Error('This video is too narrow or too wide for the model (at most 2.5 times as wide as high, or the other way round).');
    const short = Math.min(info.width, info.height);
    const zoom = Math.min(1080, Math.max(480, short)) / short;
    const width = even(info.width * zoom);
    const height = even(info.height * zoom);
    const fps = Math.min(60, Math.max(24, info.fps));
    const target = path.join(dir, 'part.mp4');
    await run(ffmpegPath, ['-ss', String(start), '-i', file, '-t', String(seconds), '-map', '0:v:0', '-an', '-map_metadata', '-1', '-vf', `fps=${fps},scale=${width}:${height}:flags=lanczos,setsar=1`,
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-pix_fmt', 'yuv420p', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-movflags', '+faststart', target]);
    const bytes = await fs.promises.readFile(target);
    if (bytes.length < 1000) throw new Error('The video has no picture at that time.');
    return { ok: true, bytes, width, height, fps };
  });
};

/** The model's answer without its handles: the size, frame rate, number of frames and sound of the chosen part of the original. */
const fitPart = async ({ ffmpegPath, source, edited, start, seconds, lead, sentSeconds, soft = true, tempRoot = os.tmpdir() }) => {
  checkPart(start, seconds);
  if (!(lead >= 0) || !(sentSeconds >= lead + seconds - 0.05)) throw new Error('The handles of the chosen part are not valid.');
  return inFolder(tempRoot, async (dir) => {
    const file = await fileOf(dir, 'in', source);
    const answer = await fileOf(dir, 'edited', edited);
    const [info, made] = [await probe(ffmpegPath, file), await probe(ffmpegPath, answer)];
    const stretch = sentSeconds / made.duration;
    if (stretch < 0.9 || stretch > 1.1) return { ok: false, wrongLength: true, error: `The model returned ${made.duration.toFixed(1)} s for ${sentSeconds.toFixed(1)} s, so the new part does not fit in the clip.` };
    const frames = Math.max(1, Math.ceil(seconds * info.fps - 0.01));
    const fade = Math.min(SOFT_FRAMES, Math.floor(frames / 4));
    const width = even(info.width);
    const height = even(info.height);
    const softly = soft && fade > 0 ? `,format=yuva420p,fade=t=in:s=0:n=${fade}:alpha=1,fade=t=out:s=${frames - fade}:n=${fade}:alpha=1` : '';
    // The new picture lies on the original one, so colours keep the marks of the original and a missing last frame is never black.
    const filter = [
      `[0:v]fps=${info.fps},scale=${width}:${height},setsar=1,tpad=stop_mode=clone:stop=2,trim=end_frame=${frames},setpts=PTS-STARTPTS[old]`,
      `[1:v]setpts=(PTS-STARTPTS)*${stretch.toFixed(6)},fps=${info.fps},trim=start=${lead.toFixed(4)},setpts=PTS-STARTPTS,scale=${width}:${height}:flags=lanczos,setsar=1,tpad=stop_mode=clone:stop=${Math.ceil(info.fps / 2)},trim=end_frame=${frames}${softly}[new]`,
      '[old][new]overlay=eof_action=repeat:format=auto,format=yuv420p[v]',
    ].join(';');
    const target = path.join(dir, 'out.mp4');
    await run(ffmpegPath, ['-ss', String(start), '-t', String(seconds + 0.5), '-i', file, '-i', answer, '-filter_complex', filter, '-map', '[v]', '-map', '0:a:0?', '-t', String(frames / info.fps), '-frames:v', String(frames),
      '-map_metadata', '-1', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', target]);
    return { ok: true, bytes: await fs.promises.readFile(target), frames, fps: info.fps };
  });
};

const register = ({ ipcMain, ffmpegPath }) => {
  const guard = (work) => async (_event, payload) => {
    try { return await work({ ...(payload || {}), tempRoot: undefined, ffmpegPath }); } catch (error) { return { ok: false, error: error instanceof Error ? error.message : String(error) }; }
  };
  ipcMain.handle('momentEdit:cut', guard(cutPart));
  ipcMain.handle('momentEdit:fit', guard(fitPart));
};

module.exports = { register, cutPart, fitPart, SOFT_FRAMES };
