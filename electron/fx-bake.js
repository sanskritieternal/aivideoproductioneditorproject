/**
 * FX bake: the renderer runs a clip's GPU effect stack frame by frame and
 * streams raw RGBA frames here; ffmpeg encodes them to an intermediate
 * ProRes 422 HQ .mov (with the clip's original audio) that the HQ export
 * then uses instead of the source. Stills are written as PNG.
 */
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const { localOnlyInputs } = require('./ffmpeg-protocols');

const sessions = new Map();
const copies = new Map();
let sessionCounter = 0;

const safeName = (value) => String(value || 'fx').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 96) || 'fx';

const ensureBakeDir = (folderPath) => {
  if (!folderPath || typeof folderPath !== 'string') throw new Error('A project folder is required for FX bake.');
  const dir = path.join(folderPath, 'renders', 'fx');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};

const toBuffer = (bytes) => {
  if (!bytes) throw new Error('Missing frame data.');
  if (Buffer.isBuffer(bytes)) return bytes;
  if (bytes instanceof ArrayBuffer) return Buffer.from(bytes);
  if (ArrayBuffer.isView(bytes)) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  throw new Error('Unsupported frame data.');
};

function registerFxBakeIpc(ipcMain, { getFfmpegPath, resolveSourcePath }) {
  ipcMain.handle('fx:bakeDir', async (_event, { folderPath, name, extension }) => {
    try {
      const dir = ensureBakeDir(folderPath);
      const outputPath = path.join(dir, `${safeName(name)}.${safeName(extension || 'mov')}`);
      return { ok: true, dir, path: outputPath, url: pathToFileURL(outputPath).href };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  ipcMain.handle('fx:resolveSource', async (_event, { folderPath, media }) => {
    const sourcePath = resolveSourcePath ? resolveSourcePath(folderPath, media) : null;
    return sourcePath ? { ok: true, path: sourcePath } : { ok: false, error: 'Source file is missing or offline.' };
  });

  // A full-size copy of the part of an original that a clip uses, in a form the page can play: the effect bake reads it when it
  // cannot play the original itself (a ProRes .mov, an .mkv), so effects are never rendered from the small preview copy.
  ipcMain.handle('fx:sourceCopy', async (_event, { folderPath, name, media, start, duration }) => {
    try {
      const sourcePath = resolveSourcePath ? resolveSourcePath(folderPath, media) : null;
      if (!sourcePath) throw new Error('Source file is missing or offline.');
      const outputPath = path.join(ensureBakeDir(folderPath), `${safeName(name)}.mp4`);
      const args = ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(Math.max(0, Number(start) || 0)), '-i', sourcePath];
      // One second more than asked, so the last frame is there whatever the frame rate is.
      if (Number(duration) > 0) args.push('-t', String(Number(duration) + 1));
      args.push('-map', '0:v:0', '-an', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'fast', '-crf', '12', '-pix_fmt', 'yuv420p', outputPath);
      const child = spawn(getFfmpegPath(), localOnlyInputs(args), { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (chunk) => {
        stderr = (stderr + chunk.toString()).slice(-4000);
      });
      copies.set(outputPath, child);
      const code = await new Promise((resolve) => {
        child.on('error', () => resolve(-1));
        child.on('close', resolve);
      });
      copies.delete(outputPath);
      if (code !== 0) {
        fs.rmSync(outputPath, { force: true });
        throw new Error(`The original could not be read. ${stderr}`.trim());
      }
      return { ok: true, path: outputPath, url: pathToFileURL(outputPath).href };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  /** Removes a source copy after its bake, and stops it first when it is still being made (cancel). */
  ipcMain.handle('fx:removeSourceCopy', async (_event, { folderPath, name }) => {
    try {
      const outputPath = path.join(ensureBakeDir(folderPath), `${safeName(name)}.mp4`);
      copies.get(outputPath)?.kill('SIGKILL');
      fs.rmSync(outputPath, { force: true });
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  ipcMain.handle('fx:bakeImage', async (_event, { folderPath, name, bytes, ext }) => {
    try {
      const dir = ensureBakeDir(folderPath);
      // Only still formats the app writes itself (PNG previews, OpenEXR renders).
      const extension = ext === 'exr' ? 'exr' : 'png';
      const outputPath = path.join(dir, `${safeName(name)}.${extension}`);
      fs.writeFileSync(outputPath, toBuffer(bytes));
      return { ok: true, path: outputPath, url: pathToFileURL(outputPath).href };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  ipcMain.handle('fx:bakeVideoBegin', async (_event, options) => {
    try {
      const { folderPath, name, width, height, fps, audioMedia, audioStart, audioDuration } = options || {};
      const w = Math.round(Number(width));
      const h = Math.round(Number(height));
      const rate = Number(fps) || 24;
      if (!(w > 0 && h > 0) || w % 2 || h % 2) throw new Error(`Invalid bake size ${w}x${h} (must be even).`);
      const dir = ensureBakeDir(folderPath);
      const outputPath = path.join(dir, `${safeName(name)}.mov`);
      const audioPath = audioMedia && resolveSourcePath ? resolveSourcePath(folderPath, audioMedia) : null;

      const args = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(rate), '-i', 'pipe:0'];
      if (audioPath) {
        args.push('-ss', String(Math.max(0, Number(audioStart) || 0)));
        if (Number(audioDuration) > 0) args.push('-t', String(Number(audioDuration)));
        // apad: sound that ends before the picture is filled with silence, so it never cuts the picture short (audit F-0032).
        args.push('-i', audioPath, '-map', '0:v:0', '-map', '1:a:0?', '-af', 'apad', '-c:a', 'pcm_s16le');
      }
      // The frames are RGB: convert with the HD formula and say so in the file. ffmpeg's default is the
      // standard-definition one with no label, and the export then read the colours wrongly (APP-722). The
      // setparams filter puts the same tags on the frames: ffmpeg 7.1 and newer write the file tags from the frames
      // and ignore the output options alone (APP-805).
      args.push('-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv422p10le,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv');
      args.push('-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le', '-vendor', 'apl0', '-shortest', outputPath);

      const child = spawn(getFfmpegPath(), localOnlyInputs(args), { stdio: ['pipe', 'ignore', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (chunk) => {
        stderr = (stderr + chunk.toString()).slice(-4000);
      });
      const exited = new Promise((resolve) => child.on('close', (code) => resolve(code)));
      child.stdin.on('error', () => {});
      sessionCounter += 1;
      const id = `bake-${Date.now()}-${sessionCounter}`;
      sessions.set(id, { child, exited, outputPath, frameBytes: w * h * 4, getStderr: () => stderr });
      return { ok: true, sessionId: id };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  /** Waits until FFmpeg takes more frames. False when it stopped instead: then 'drain' would never come. */
  const drained = ({ child }) => new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) { resolve(false); return; }
    const done = (value) => {
      child.stdin.off('drain', onDrain);
      child.stdin.off('error', onStop);
      child.off('close', onStop);
      resolve(value);
    };
    const onDrain = () => done(true);
    const onStop = () => done(false);
    child.stdin.once('drain', onDrain);
    child.stdin.once('error', onStop);
    child.once('close', onStop);
  });

  ipcMain.handle('fx:bakeVideoFrame', async (_event, { sessionId, pixels }) => {
    const session = sessions.get(sessionId);
    if (!session) return { ok: false, error: 'Unknown bake session.' };
    try {
      const buffer = toBuffer(pixels);
      if (buffer.length !== session.frameBytes) throw new Error(`Frame has ${buffer.length} bytes, expected ${session.frameBytes}.`);
      const accepted = session.child.stdin.write(buffer);
      if (!accepted && !(await drained(session))) {
        await session.exited;
        throw new Error(`ffmpeg stopped before the last frame. ${session.getStderr()}`.trim());
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  ipcMain.handle('fx:bakeVideoEnd', async (_event, { sessionId, cancel }) => {
    const session = sessions.get(sessionId);
    if (!session) return { ok: false, error: 'Unknown bake session.' };
    sessions.delete(sessionId);
    try {
      if (cancel) {
        session.child.kill('SIGKILL');
        await session.exited;
        fs.rmSync(session.outputPath, { force: true });
        return { ok: true, canceled: true };
      }
      session.child.stdin.end();
      const code = await session.exited;
      if (code !== 0) throw new Error(`ffmpeg exited with ${code}: ${session.getStderr()}`);
      return { ok: true, path: session.outputPath, url: pathToFileURL(session.outputPath).href };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  });
}

module.exports = { registerFxBakeIpc };
