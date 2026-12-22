// Cuts a part out of a video that is in memory: base64 in, an mp4 (H.264, AAC) out. Used before a clip goes to a model that has no start time
// of its own. The picture is encoded again, so the cut is exact and not at the nearest key frame. The same input gives the same bytes.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn: nodeSpawn } = require('child_process');
const { localOnlyInputs } = require('./ffmpeg-protocols');

const MAX_BYTES = 300 * 1024 * 1024;
const MAX_SECONDS = 600;

const cutVideoFromData = async ({ data, mimeType, start, seconds, ffmpegPath, spawn = nodeSpawn, tempRoot = os.tmpdir() }) => {
  const from = Number(start);
  const length = Number(seconds);
  if (!Number.isFinite(from) || from < 0 || !Number.isFinite(length) || length <= 0 || length > MAX_SECONDS) throw new Error('The part to cut out is not valid.');
  const bytes = Buffer.from(String(data || ''), 'base64');
  if (!bytes.length) throw new Error('The video is empty.');
  if (bytes.length > MAX_BYTES) throw new Error('The video is too large to cut here (300 MB at most).');
  const dir = await fs.promises.mkdtemp(path.join(tempRoot, 'cut-video-'));
  try {
    const extension = /webm/i.test(String(mimeType)) ? '.webm' : /quicktime/i.test(String(mimeType)) ? '.mov' : '.mp4';
    const source = path.join(dir, `in${extension}`);
    const target = path.join(dir, 'out.mp4');
    await fs.promises.writeFile(source, bytes);
    const args = localOnlyInputs(['-y', '-loglevel', 'error', '-ss', String(from), '-i', source, '-t', String(length), '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1',
      '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact',
      '-movflags', '+faststart', target]);
    await new Promise((resolve, reject) => {
      let stderr = '';
      const child = spawn(ffmpegPath, args, { windowsHide: true });
      child.stderr?.on('data', (chunk) => { stderr = (stderr + String(chunk)).slice(-4000); });
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}: ${stderr.trim().split('\n').slice(-2).join(' ')}`))));
    });
    const out = await fs.promises.readFile(target);
    if (out.length < 1000) throw new Error('The video has no picture at that time.');
    return { ok: true, data: out.toString('base64'), mimeType: 'video/mp4' };
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
};

module.exports = { cutVideoFromData };
