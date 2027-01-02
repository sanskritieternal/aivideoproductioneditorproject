/**
 * Measures the pace of a local video for Analysis, "Compare pace": cut times, how loud it is, and where somebody seems to talk.
 *
 *   pacing:measure  { filePath, threshold?, jobId? } -> { ok, duration, cuts, hasSound, step, levels: number[], talk: [{ start, end }] } | { ok: false, canceled?, error? }
 *   pacing:cancel   { jobId }
 *
 * ffmpeg reads the file on this computer; nothing is uploaded. Only numbers leave this module: no words, no pictures.
 *
 * Talking is an ESTIMATE from the sound alone. A window counts as talking when it has a voice pitch (80 to 400 Hz) in part of its frames and
 * its loudness goes up and down the way syllables and pauses do. Singing can be taken for talking; a whisper can be missed.
 */
const { assertVideoFile, detectCuts, runFfmpeg } = require('./analysis-tools');

const RATE = 8000;
const FRAME = 256; // 32 ms
const FRAMES_PER_LEVEL = 3;
const WINDOW = 32; // about 1 second
const HOP = 8;
const SILENT_DB = -90;
const MAX_SECONDS = 60 * 60;
const SOUND_TIMEOUT_MS = 10 * 60 * 1000;

/** Loudness (dB of full scale) and voice pitch (Hz, 0 = none) of one 32 ms piece. */
const readFrame = (pcm, at) => {
  let mean = 0;
  for (let i = 0; i < FRAME; i += 1) mean += pcm[at + i];
  mean /= FRAME;
  const x = new Float64Array(FRAME);
  let energy = 0;
  for (let i = 0; i < FRAME; i += 1) { x[i] = (pcm[at + i] - mean) / 32768; energy += x[i] * x[i]; }
  const db = energy > 0 ? Math.max(SILENT_DB, 10 * Math.log10(energy / FRAME)) : SILENT_DB;
  if (db < -55) return { db, pitch: 0 };
  let best = 0;
  let bestLag = 0;
  for (let lag = RATE / 400; lag <= RATE / 80; lag += 1) {
    let sum = 0;
    let a = 0;
    let b = 0;
    for (let i = 0; i + lag < FRAME; i += 1) { sum += x[i] * x[i + lag]; a += x[i] * x[i]; b += x[i + lag] * x[i + lag]; }
    const r = a > 0 && b > 0 ? sum / Math.sqrt(a * b) : 0;
    if (r > best + 0.02) { best = r; bestLag = lag; }
  }
  return { db, pitch: best > 0.6 ? RATE / bestLag : 0 };
};

const spread = (values) => {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
};
const quantile = (values, q) => { const s = [...values].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : SILENT_DB; };

const windowStats = (frames) => {
  const db = frames.map((f) => Math.max(-60, f.db));
  const pitches = frames.filter((f) => f.pitch > 0).map((f) => 12 * Math.log2(f.pitch / 100));
  return { loud: quantile(db, 0.9), voiced: pitches.length / frames.length, moves: spread(db), pitchMoves: spread(pitches) };
};
const isTalk = (s) => s.loud > -42 && s.voiced >= 0.2 && s.voiced <= 0.95 && s.moves >= 5 && s.pitchMoves >= 0.5;

/** Talking spans from the frames: windows that sound like talking, joined over pauses shorter than 0.6 s and cut to the audible part. */
const findTalk = (frames) => {
  const marks = new Uint8Array(frames.length);
  for (let i = 0; i + WINDOW <= frames.length; i += HOP) {
    if (isTalk(windowStats(frames.slice(i, i + WINDOW)))) marks.fill(1, i, i + WINDOW);
  }
  const seconds = FRAME / RATE;
  const spans = [];
  for (let i = 0; i < frames.length; i += 1) {
    if (!marks[i] || frames[i].db < -48) continue;
    const last = spans[spans.length - 1];
    if (last && (i - last.end) * seconds < 0.6) last.end = i + 1; else spans.push({ start: i, end: i + 1 });
  }
  return spans.map((s) => ({ start: Math.round(s.start * seconds * 100) / 100, end: Math.round(s.end * seconds * 100) / 100 })).filter((s) => s.end - s.start >= 0.3);
};

const pause = () => new Promise((resolve) => { setImmediate(resolve); });

/** 16-bit mono samples at 8 kHz into loudness steps and talking spans. Lets the app breathe while it works. */
const readSound = async (pcm, isCanceled = () => false) => {
  const frames = [];
  for (let at = 0; at + FRAME <= pcm.length; at += FRAME) {
    frames.push(readFrame(pcm, at));
    if (frames.length % 500 === 0) { if (isCanceled()) throw new Error('Stopped.'); await pause(); }
  }
  const levels = [];
  for (let i = 0; i < frames.length; i += FRAMES_PER_LEVEL) {
    const part = frames.slice(i, i + FRAMES_PER_LEVEL);
    levels.push(Math.round(10 * Math.log10(part.reduce((sum, f) => sum + 10 ** (f.db / 10), 0) / part.length) * 10) / 10);
  }
  return { step: (FRAME * FRAMES_PER_LEVEL) / RATE, levels, talk: findTalk(frames) };
};

const buildSoundArgs = (filePath) => ['-hide_banner', '-loglevel', 'error', '-i', filePath, '-vn', '-sn', '-dn', '-map', '0:a:0', '-ac', '1', '-ar', String(RATE), '-f', 's16le', 'pipe:1'];

const measurePacing = async ({ ffmpegPath, filePath, threshold, spawn, onSpawn, isCanceled }) => {
  assertVideoFile(filePath);
  const cuts = await detectCuts({ ffmpegPath, filePath, threshold, spawn, onSpawn });
  if (!cuts.ok) return cuts;
  if (cuts.duration > MAX_SECONDS) return { ok: false, error: 'The video is longer than 60 minutes. Use a shorter file.' };
  const run = await runFfmpeg({ ffmpegPath, args: buildSoundArgs(filePath), spawn, timeoutMs: SOUND_TIMEOUT_MS, onSpawn });
  if (run.code !== 0 && !/matches no streams/i.test(run.stderr)) throw new Error(run.stderr.trim().split(/\r?\n/).pop() || 'ffmpeg could not read the sound.');
  const hasSound = run.code === 0 && run.stdout.length >= FRAME * 2;
  if (!hasSound) return { ...cuts, hasSound: false, step: 0, levels: [], talk: [] };
  const pcm = new Int16Array(run.stdout.buffer.slice(run.stdout.byteOffset, run.stdout.byteOffset + run.stdout.length - (run.stdout.length % 2)));
  return { ...cuts, hasSound: true, ...(await readSound(pcm, isCanceled)) };
};

const register = ({ ipcMain, ffmpegPath, assertNotSensitivePath }) => {
  const jobs = new Map();
  ipcMain.handle('pacing:measure', async (_event, payload) => {
    const jobId = String((payload && payload.jobId) || Date.now());
    const job = { canceled: false, child: null };
    jobs.set(jobId, job);
    try {
      const filePath = payload && payload.filePath;
      if (assertNotSensitivePath && filePath) await assertNotSensitivePath(filePath);
      return await measurePacing({
        ffmpegPath, filePath, threshold: payload && payload.threshold, isCanceled: () => job.canceled,
        onSpawn: (child) => { job.child = child; if (job.canceled) { try { child.kill(); } catch { /* gone */ } } },
      });
    } catch (error) {
      if (job.canceled) return { ok: false, canceled: true };
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    } finally { jobs.delete(jobId); }
  });
  ipcMain.handle('pacing:cancel', async (_event, payload) => {
    const job = jobs.get(String(payload && payload.jobId));
    if (!job) return { ok: false };
    job.canceled = true;
    if (job.child) { try { job.child.kill(); } catch { /* gone */ } }
    return { ok: true };
  });
};

module.exports = { register, measurePacing, readSound, readFrame, findTalk, windowStats, buildSoundArgs, RATE };
