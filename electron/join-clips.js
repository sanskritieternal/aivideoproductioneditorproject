// Joins several clips into one (a long shot filmed as chained clips, plan 100). The clips arrive in memory as base64; the joined clip leaves
// the same way. It re-encodes (the pieces come from separate calls, so their streams only match by luck) and cuts the result to `seconds`
// when that is given. A clip with its own `seconds` is cut or held on its last frame to that length, so a film changed piece by piece keeps its
// timing (character swap, plan 103), and `soundFrom` puts the sound of the film it came from over the whole. A piece with no sound is given silence when the others have some, so the joined clip never loses a voice.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn: nodeSpawn } = require('child_process');
const { localOnlyInputs } = require('./ffmpeg-protocols');

const MAX_TOTAL_BYTES = 600 * 1024 * 1024;
const MAX_CLIPS = 12;

const run = (spawn, binary, args, collect = false) => new Promise((resolve, reject) => {
  let stderr = '';
  const child = spawn(binary, localOnlyInputs(args), { windowsHide: true });
  child.stderr?.on('data', (chunk) => { if (stderr.length < 200000) stderr += String(chunk); });
  child.on('error', reject);
  child.on('close', (code) => {
    if (collect) return resolve(stderr);
    return code === 0 ? resolve(stderr) : reject(new Error(`ffmpeg exited with ${code}: ${stderr.trim().split('\n').slice(-2).join(' ')}`));
  });
});

/** What ffmpeg says about a file ("ffmpeg -i" with no output prints the streams): audio, length in seconds, and the picture size. */
const probeClip = async (spawn, binary, file) => {
  const stderr = await run(spawn, binary, ['-hide_banner', '-i', file], true);
  if (!/Stream #\d+:\d+/.test(stderr)) throw new Error('A clip could not be read.');
  const time = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr);
  const size = /Stream #\d+:\d+[^\n]*Video:[^\n]*?, (\d{2,5})x(\d{2,5})/.exec(stderr);
  return {
    audio: /Stream #\d+:\d+[^\n]*: Audio:/.test(stderr),
    seconds: time ? Number(time[1]) * 3600 + Number(time[2]) * 60 + Number(time[3]) : 0,
    width: size ? Number(size[1]) : 0,
    height: size ? Number(size[2]) : 0,
  };
};

/**
 * The ffmpeg arguments for joining files (pure, so a test can read them). `infos` is one `{ audio, seconds, width, height }` per file.
 * `lengths` gives a piece its exact length (0 = as it is); `soundFile` is the number of an extra input whose sound replaces that of the pieces.
 * Every piece is scaled to the size of the first and given the same frame rate; a piece with no sound gets silence of its own length.
 */
const buildJoinArgs = ({ files, infos, seconds, output, lengths = [], fps = 24, soundFile = '' }) => {
  const anyAudio = !soundFile && infos.some((info) => info.audio);
  const width = (infos[0] && infos[0].width) || 1280;
  const height = (infos[0] && infos[0].height) || 720;
  const even = (value) => Math.max(2, Math.floor(value / 2) * 2);
  const args = ['-y', '-loglevel', 'error'];
  files.forEach((file) => args.push('-i', file));
  if (soundFile) args.push('-i', soundFile);
  const filters = [];
  const labels = [];
  files.forEach((_file, index) => {
    const exact = lengths[index] > 0 ? lengths[index] : 0;
    filters.push(`[${index}:v]scale=${even(width)}:${even(height)}:force_original_aspect_ratio=decrease,pad=${even(width)}:${even(height)}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${fps}${exact ? `,tpad=stop_mode=clone:stop_duration=${exact},trim=duration=${exact},setpts=PTS-STARTPTS` : ''},format=yuv420p[v${index}]`);
    if (anyAudio) {
      if (infos[index].audio) filters.push(`[${index}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo${exact ? `,apad,atrim=duration=${exact},asetpts=PTS-STARTPTS` : ''}[a${index}]`);
      else filters.push(`anullsrc=r=44100:cl=stereo,atrim=duration=${exact || Math.max(0.1, infos[index].seconds || 0.1)}[a${index}]`);
      labels.push(`[v${index}][a${index}]`);
    } else labels.push(`[v${index}]`);
  });
  filters.push(`${labels.join('')}concat=n=${files.length}:v=1:a=${anyAudio ? 1 : 0}[outv]${anyAudio ? '[outa]' : ''}`);
  args.push('-filter_complex', filters.join(';'), '-map', '[outv]');
  if (anyAudio) args.push('-map', '[outa]');
  // the ? keeps a silent original from being an error
  if (soundFile) args.push('-map', `${files.length}:a:0?`);
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18');
  if (anyAudio || soundFile) args.push('-c:a', 'aac', '-b:a', '192k');
  if (seconds && seconds > 0) args.push('-t', String(seconds));
  args.push('-movflags', '+faststart', output);
  return args;
};

/** `clips` is a list of `{ data (base64), mimeType, seconds? }` in play order; `soundFrom` is one more such file. Returns the joined clip as base64 mp4. */
const joinClipsFromData = async ({ clips, seconds, fps, soundFrom, ffmpegPath, spawn = nodeSpawn, fsApi = fs.promises, tempRoot = os.tmpdir() }) => {
  if (!Array.isArray(clips) || clips.length < (soundFrom ? 1 : 2)) throw new Error('Joining needs at least two clips.');
  if (clips.length > MAX_CLIPS) throw new Error(`At most ${MAX_CLIPS} clips can be joined at once.`);
  const inputs = soundFrom ? [...clips, soundFrom] : clips;
  const buffers = inputs.map((clip) => Buffer.from(String(clip?.data || ''), 'base64'));
  if (buffers.some((buffer) => !buffer.length)) throw new Error('A clip is empty.');
  if (buffers.reduce((sum, buffer) => sum + buffer.length, 0) > MAX_TOTAL_BYTES) throw new Error('The clips are too large to join here.');
  const dir = await fsApi.mkdtemp(path.join(tempRoot, 'join-clips-'));
  try {
    const files = [];
    for (let index = 0; index < buffers.length; index += 1) {
      const mime = String(inputs[index]?.mimeType || '');
      const extension = /webm/i.test(mime) ? '.webm' : /quicktime/i.test(mime) ? '.mov' : '.mp4';
      const file = path.join(dir, `part${index}${extension}`);
      await fsApi.writeFile(file, buffers[index]);
      files.push(file);
    }
    const soundFile = soundFrom ? files.pop() : '';
    const infos = [];
    for (const file of files) infos.push(await probeClip(spawn, ffmpegPath, file));
    const output = path.join(dir, 'joined.mp4');
    await run(spawn, ffmpegPath, buildJoinArgs({ files, infos, seconds: Number(seconds) || 0, output, lengths: clips.map((clip) => Number(clip.seconds) || 0), fps: Number(fps) >= 1 && Number(fps) <= 120 ? Number(fps) : 24, soundFile }));
    return { ok: true, mimeType: 'video/mp4', data: (await fsApi.readFile(output)).toString('base64') };
  } finally {
    await fsApi.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
};

module.exports = { joinClipsFromData, buildJoinArgs, MAX_CLIPS };
