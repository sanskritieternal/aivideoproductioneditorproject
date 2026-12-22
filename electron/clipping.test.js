// AI Clipping's desktop half with the real ffmpeg, on videos made by ffmpeg itself (coloured pictures and tones, so every result can be measured).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { audioPart, previewPart, renderClip } = require('./clipping-render');
const { createStore } = require('./clipping-drafts');
const { register } = require('./clipping-ipc');
const { detectCuts, parseProbe } = require('./analysis-tools');
const { resolveFfmpegPath } = require('./studio-render');

const ffmpegPath = resolveFfmpegPath();
const hasFfmpeg = spawnSync(ffmpegPath, ['-version']).status === 0;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clipping test's "));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const run = (...args) => execFileSync(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd: dir, maxBuffer: 1 << 28 });
const video = path.join(dir, 'long #1.mp4');
const mute = path.join(dir, 'mute.mp4');
const late = path.join(dir, 'late.mkv');

/** The average colour of the middle of a frame. */
const colourAt = (file, time) => { const raw = run('-ss', String(time), '-i', file, '-frames:v', '1', '-vf', 'crop=iw/4:ih/4,scale=1:1,format=rgb24', '-f', 'rawvideo', 'pipe:1'); return [raw[0], raw[1], raw[2]]; };
const probe = (file) => parseProbe(spawnSync(ffmpegPath, ['-hide_banner', '-i', file]).stderr.toString());
const samples = (file) => { const raw = run('-i', file, '-f', 's16le', '-ac', '1', '-ar', '16000', 'pipe:1'); return new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength - (raw.byteLength % 2))); };
const firstLoud = (list) => list.findIndex((value) => Math.abs(value) > 2000) / 16000;

test('make the videos', { skip: !hasFfmpeg }, () => {
  // 0 to 20 s: red | green | blue side by side; from 20 s on the order is blue | red | green. A tone sounds from 10 s to 12 s.
  const bars = (a, b, c) => `color=${a}:s=214x360:r=25,pad=640:360[x];color=${b}:s=212x360:r=25[y];color=${c}:s=214x360:r=25[z];[x][y]overlay=214:0[w];[w][z]overlay=426:0`;
  const part = (name, graph) => run('-filter_complex', `${graph}[v]`, '-map', '[v]', '-t', '20', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', name);
  part('a.mp4', bars('red', 'lime', 'blue'));
  part('b.mp4', bars('blue', 'red', 'lime'));
  fs.writeFileSync(path.join(dir, 'list.txt'), "file 'a.mp4'\nfile 'b.mp4'\n");
  run('-f', 'concat', '-i', 'list.txt', '-c', 'copy', mute);
  run('-i', mute, '-f', 'lavfi', '-i', "aevalsrc='0.5*sin(2*PI*440*t)*between(t,10,12)':s=48000:d=40", '-c:v', 'copy', '-c:a', 'aac', video);
  // The sound of this file starts 3 s after its picture.
  run('-i', mute, '-itsoffset', '3', '-f', 'lavfi', '-i', 'sine=440:d=10', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', late);
});

test('the sound of a part has the right length and place', { skip: !hasFfmpeg }, async () => {
  const part = await audioPart({ ffmpegPath, filePath: video, start: 5, seconds: 10 });
  assert.equal(part.mimeType, 'audio/flac');
  fs.writeFileSync(path.join(dir, 'part.flac'), Buffer.from(part.base64, 'base64'));
  const heard = samples('part.flac');
  assert.ok(Math.abs(heard.length / 16000 - 10) < 0.05, `${heard.length / 16000} s`);
  assert.ok(Math.abs(firstLoud(heard) - 5) < 0.03, `the tone starts at ${firstLoud(heard)}`);
  assert.equal(part.base64, (await audioPart({ ffmpegPath, filePath: video, start: 5, seconds: 10 })).base64, 'the same bytes, so a kept answer is found again');
});

test('sound that starts after the picture keeps its place', { skip: !hasFfmpeg }, async () => {
  const part = await audioPart({ ffmpegPath, filePath: late, start: 0, seconds: 8 });
  fs.writeFileSync(path.join(dir, 'late.flac'), Buffer.from(part.base64, 'base64'));
  assert.ok(Math.abs(firstLoud(samples('late.flac')) - 3) < 0.06, `starts at ${firstLoud(samples('late.flac'))}`);
});

test('a video without sound is said so, and a bad part is refused', { skip: !hasFfmpeg }, async () => {
  await assert.rejects(audioPart({ ffmpegPath, filePath: mute, start: 0, seconds: 5 }), /has no sound/);
  await assert.rejects(audioPart({ ffmpegPath, filePath: video, start: -1, seconds: 5 }), /not valid/);
  await assert.rejects(audioPart({ ffmpegPath, filePath: path.join(dir, 'gone.mp4'), start: 0, seconds: 5 }), /gone/);
});

test('a tall clip follows the crop: it glides inside a shot and jumps at the cut', { skip: !hasFfmpeg }, async () => {
  const { cuts } = await detectCuts({ ffmpegPath, filePath: video });
  assert.deepEqual(cuts, [20]);
  const outPath = path.join(dir, 'tall.mp4');
  const seen = [];
  const words = 'These words are burned in here'.split(' ').map((text, i) => ({ text, start: 1 + i * 0.4, end: 1.35 + i * 0.4 }));
  const result = await renderClip({
    ffmpegPath, filePath: video, outPath, onProgress: (fraction) => seen.push(fraction),
    job: { start: 8, end: 26, shape: '9:16', cuts, crop: [{ time: 9, x: 0.16, y: 0.5 }, { time: 13, x: 0.84, y: 0.5 }, { time: 20, x: 0.84, y: 0.5 }], captions: { words, styleId: 'clean-white' } },
  });
  const made = probe(outPath);
  assert.deepEqual([made.width, made.height], [1080, 1920]);
  assert.ok(Math.abs(made.duration - 18) < 0.08, `${made.duration} s`);
  assert.ok(Math.abs(result.seconds - 18) < 0.02);
  assert.ok(seen.length > 1 && seen.at(-1) > 0.9);
  const main = (time) => { const colour = colourAt(outPath, time); return ['red', 'green', 'blue'][colour.indexOf(Math.max(...colour))]; };
  assert.equal(main(0.5), 'red');
  assert.equal(main(3), 'green', 'half way of the glide');
  assert.equal(main(8), 'blue');
  assert.equal(main(11.9), 'blue');
  assert.equal(main(12.02), 'green', 'the first picture after the cut is already in the new place');
  assert.ok(Math.abs(firstLoud(samples(outPath)) - 2) < 0.05, 'sound and picture stay together');
  // The words are drawn: the lower part of the picture has bright letters in it while they are said, and none before.
  const bright = (time) => { const raw = run('-ss', String(time), '-i', outPath, '-frames:v', '1', '-vf', 'crop=iw:ih/2:0:ih/2,format=gray', '-f', 'rawvideo', 'pipe:1'); return raw.filter((value) => value > 200).length; };
  assert.equal(bright(0.3), 0);
  assert.ok(bright(2) > 1000, `${bright(2)} bright pixels`);
  assert.deepEqual(fs.readdirSync(dir).filter((name) => name.includes('rendering')), []);
});

test('every shape has its size, also from a video without sound', { skip: !hasFfmpeg }, async () => {
  for (const [shape, width, height] of [['1:1', 1080, 1080], ['4:5', 1080, 1350], ['16:9', 1920, 1080]]) {
    const outPath = path.join(dir, `${width}x${height}.mp4`);
    await renderClip({ ffmpegPath, filePath: mute, outPath, job: { start: 2, end: 4, shape, cuts: [], crop: [], captions: null } });
    const made = probe(outPath);
    assert.deepEqual([made.width, made.height], [width, height]);
  }
});

test('a clip with very many shots does not break the filter', { skip: !hasFfmpeg }, async () => {
  const cuts = Array.from({ length: 150 }, (_, i) => 1 + i * 0.2);
  const outPath = path.join(dir, 'many.mp4');
  await renderClip({ ffmpegPath, filePath: video, outPath, job: { start: 1, end: 32, shape: '9:16', cuts, crop: cuts.map((time, i) => ({ time, x: i % 2 ? 0.2 : 0.8, y: 0.5 })), captions: null } });
  assert.ok(probe(outPath).duration > 30.8);
});

test('Stop leaves no file, and the source is never replaced', { skip: !hasFfmpeg }, async () => {
  const controller = new AbortController();
  const outPath = path.join(dir, 'stopped.mp4');
  const job = { start: 0, end: 40, shape: '9:16', cuts: [], crop: [], captions: null };
  const making = renderClip({ ffmpegPath, filePath: video, outPath, job, signal: controller.signal });
  setTimeout(() => controller.abort(), 300);
  await assert.rejects(making, { name: 'AbortError' });
  assert.deepEqual(fs.readdirSync(dir).filter((name) => name.startsWith('stopped')), []);
  await assert.rejects(renderClip({ ffmpegPath, filePath: video, outPath: video, job }), /cannot replace/);
});

test('the small copy to look at is the asked part', { skip: !hasFfmpeg }, async () => {
  const copy = await previewPart({ ffmpegPath, filePath: video, start: 18, end: 24 });
  fs.writeFileSync(path.join(dir, 'preview.mp4'), copy.bytes);
  assert.ok(Math.abs(probe(path.join(dir, 'preview.mp4')).duration - 6) < 0.1);
});

const draft = (id) => ({ version: 1, id, source: { path: `C:/${id}.mp4`, name: `${id}.mp4`, size: 5, duration: 60, width: 1, height: 1, fps: 25 }, parts: [[{ text: 'a', start: 0, end: 1 }]], clips: [] });

test('saved work: newest first, the oldest goes, unsafe names and damaged files do nothing', () => {
  const folder = path.join(dir, 'drafts');
  const store = createStore(folder, { maxDrafts: 2, maxBytes: 1e6 });
  assert.deepEqual(store.list(), []);
  for (const id of ['one', 'two', 'three']) assert.equal(store.save(draft(id)).ok, true);
  assert.deepEqual(store.list().map((entry) => entry.id), ['three', 'two']);
  assert.equal(store.read('two').draft.parts[0][0].text, 'a');
  assert.equal(store.save(draft('../out')).ok, false);
  assert.equal(store.read('../drafts/two').ok, false);
  assert.equal(store.remove('..').ok, false);
  fs.writeFileSync(path.join(folder, 'broken.json'), '{');
  assert.equal(store.list().length, 2);
  store.remove('two');
  assert.deepEqual(store.list().map((entry) => entry.id), ['three']);
});

test('the page can only export into a folder the user picked, and an old file stays', { skip: !hasFfmpeg }, async () => {
  const handlers = {};
  const out = path.join(dir, 'out');
  fs.mkdirSync(out);
  const sent = [];
  register({
    ipcMain: { handle: (name, handler) => { handlers[name] = handler; } }, app: { getPath: () => dir }, ffmpegPath,
    dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [out] }) }, BrowserWindow: { fromWebContents: () => null },
  });
  const event = { sender: { send: (name, data) => sent.push([name, data]) } };
  const payload = { jobId: 'j1', filePath: video, folder: out, name: 'a: "clip"', job: { start: 1, end: 3, shape: '1:1', cuts: [], crop: [], captions: null } };
  assert.match((await handlers['clipping:export'](event, payload)).error, /Choose the folder/);
  assert.equal((await handlers['clipping:chooseFolder'](event)).folder, out);
  const first = await handlers['clipping:export'](event, payload);
  const second = await handlers['clipping:export'](event, payload);
  assert.equal(first.ok, true, first.error);
  assert.notEqual(first.path, second.path);
  assert.equal(fs.readdirSync(out).length, 2);
  assert.ok(sent.some(([name]) => name === 'clipping:progress'));
  assert.equal((await handlers['clipping:drafts'](event, { action: 'save', draft: draft('abc') })).ok, true);
  assert.equal((await handlers['clipping:drafts'](event, { action: 'list' })).drafts.length, 1);
  assert.equal((await handlers['clipping:cancel'](event, { jobId: 'none' })).ok, false);
});
