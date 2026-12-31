const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const { registerFxBakeIpc } = require('./fx-bake');

const ffmpegStatic = require('ffmpeg-static');

const makeIpc = () => {
  const handlers = new Map();
  return {
    handle: (channel, fn) => handlers.set(channel, fn),
    invoke: (channel, payload) => handlers.get(channel)({}, payload),
  };
};

test('fx bake streams RGBA frames into a ProRes intermediate', { skip: !ffmpegStatic || !fs.existsSync(ffmpegStatic) }, async () => {
  const folderPath = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-fx-bake-'));
  const ipc = makeIpc();
  registerFxBakeIpc(ipc, { getFfmpegPath: () => ffmpegStatic, resolveSourcePath: () => null });

  const width = 64;
  const height = 36;
  const begin = await ipc.invoke('fx:bakeVideoBegin', { folderPath, name: 'clip a/1', width, height, fps: 24 });
  assert.equal(begin.ok, true, begin.error);
  for (let frame = 0; frame < 12; frame += 1) {
    const pixels = new Uint8Array(width * height * 4).fill(frame * 20);
    const sent = await ipc.invoke('fx:bakeVideoFrame', { sessionId: begin.sessionId, pixels });
    assert.equal(sent.ok, true, sent.error);
  }
  const end = await ipc.invoke('fx:bakeVideoEnd', { sessionId: begin.sessionId });
  assert.equal(end.ok, true, end.error);
  assert.ok(end.path.startsWith(path.join(folderPath, 'renders', 'fx')));
  assert.match(path.basename(end.path), /^clip_a_1\.mov$/);
  const probe = execFileSync(ffmpegStatic, ['-hide_banner', '-i', end.path, '-f', 'null', '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(typeof probe, 'string');
  fs.rmSync(folderPath, { recursive: true, force: true });
});

test('fx bake rejects frames of the wrong size and odd dimensions', async () => {
  const folderPath = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-fx-bake-'));
  const ipc = makeIpc();
  registerFxBakeIpc(ipc, { getFfmpegPath: () => ffmpegStatic || 'ffmpeg', resolveSourcePath: () => null });
  const odd = await ipc.invoke('fx:bakeVideoBegin', { folderPath, name: 'odd', width: 63, height: 36, fps: 24 });
  assert.equal(odd.ok, false);
  const missing = await ipc.invoke('fx:bakeVideoFrame', { sessionId: 'nope', pixels: new Uint8Array(4) });
  assert.equal(missing.ok, false);
  const image = await ipc.invoke('fx:bakeImage', { folderPath, name: 'still', bytes: new Uint8Array([137, 80, 78, 71]) });
  assert.equal(image.ok, true);
  assert.ok(fs.existsSync(image.path));
  assert.ok(image.path.endsWith('.png'));
  const exr = await ipc.invoke('fx:bakeImage', { folderPath, name: 'plate', ext: 'exr', bytes: new Uint8Array([0x76, 0x2f, 0x31, 0x01]) });
  assert.ok(exr.ok && exr.path.endsWith('.exr'));
  const sneaky = await ipc.invoke('fx:bakeImage', { folderPath, name: 'x', ext: 'sh', bytes: new Uint8Array([1]) });
  assert.ok(sneaky.ok && sneaky.path.endsWith('.png'));
  fs.rmSync(folderPath, { recursive: true, force: true });
});

// APP-722: the intermediate was written with ffmpeg's standard-definition (BT.601) formula and no colour
// tags, so the export read it as BT.709 and pure red came out with green in it.
test('fx bake keeps colours: the intermediate is BT.709 and tagged', { skip: !ffmpegStatic || !fs.existsSync(ffmpegStatic) }, async () => {
  const folderPath = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-fx-colour-'));
  const ipc = makeIpc();
  registerFxBakeIpc(ipc, { getFfmpegPath: () => ffmpegStatic, resolveSourcePath: () => null });
  const width = 64;
  const height = 36;
  for (const colour of [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 0]]) {
    const begin = await ipc.invoke('fx:bakeVideoBegin', { folderPath, name: `c-${colour.join('-')}`, width, height, fps: 24 });
    assert.equal(begin.ok, true, begin.error);
    const pixels = new Uint8Array(width * height * 4);
    for (let i = 0; i < pixels.length; i += 4) pixels.set([...colour, 255], i);
    for (let frame = 0; frame < 3; frame += 1) await ipc.invoke('fx:bakeVideoFrame', { sessionId: begin.sessionId, pixels });
    const end = await ipc.invoke('fx:bakeVideoEnd', { sessionId: begin.sessionId });
    assert.equal(end.ok, true, end.error);
    const dir = path.join(folderPath, fs.readdirSync(folderPath)[0]);
    const file = fs.readdirSync(dir, { recursive: true }).map((n) => path.join(dir, String(n))).find((n) => n.endsWith(`c-${colour.join('-')}.mov`));
    const back = execFileSync(ffmpegStatic, ['-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=in_color_matrix=bt709:in_range=tv,format=rgb24', '-f', 'rawvideo', '-']);
    colour.forEach((value, channel) => assert.ok(Math.abs(back[channel] - value) <= 3, `${colour} came back as ${[back[0], back[1], back[2]]}`));
    const info = require('child_process').spawnSync(ffmpegStatic, ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr;
    assert.match(info, /bt709/);
  }
});

const bake = async ({ ffmpegPath, audio, frames = 96, width = 320, height = 180 }) => {
  const folderPath = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-fx-short-'));
  const ipc = makeIpc();
  registerFxBakeIpc(ipc, { getFfmpegPath: () => ffmpegPath, resolveSourcePath: () => audio });
  const begin = await ipc.invoke('fx:bakeVideoBegin', { folderPath, name: 'short', width, height, fps: 24, audioMedia: audio ? {} : null, audioDuration: frames / 24 });
  const pixels = new Uint8Array(width * height * 4).fill(90);
  let sent = { ok: true };
  for (let frame = 0; frame < frames && sent.ok; frame += 1) sent = await ipc.invoke('fx:bakeVideoFrame', { sessionId: begin.sessionId, pixels });
  const end = await ipc.invoke('fx:bakeVideoEnd', { sessionId: begin.sessionId, cancel: !sent.ok });
  return { sent, end };
};

test('sound that ends before the picture neither hangs the bake nor cuts it short (audit F-0032)', { timeout: 120000 }, async () => {
  const audio = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-fx-audio-')), 'two-seconds.wav');
  execFileSync(ffmpegStatic, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=duration=2', audio]);
  const { sent, end } = await bake({ ffmpegPath: ffmpegStatic, audio });
  assert.equal(sent.ok, true);
  assert.equal(end.ok, true, end.error);
  const counted = execFileSync(ffmpegStatic, ['-hide_banner', '-nostats', '-i', end.path, '-map', '0:v:0', '-f', 'null', '-', '-progress', 'pipe:1'], { encoding: 'utf8' });
  assert.equal(Number([...counted.matchAll(/^frame=(\d+)/gm)].pop()[1]), 96);
});

test('an FFmpeg that stops early fails the frame instead of waiting for ever (audit F-0032)', { timeout: 60000 }, async () => {
  const { sent } = await bake({ ffmpegPath: process.execPath, audio: null });
  assert.equal(sent.ok, false);
});


test('a source copy is the full-size original from the clip\'s start, and is removed again (audit F-0033)', { skip: !ffmpegStatic || !fs.existsSync(ffmpegStatic) }, async () => {
  const folderPath = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-fx-copy-'));
  const original = path.join(folderPath, 'original.mov');
  execFileSync(ffmpegStatic, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=1920x1080:rate=25:duration=4', '-c:v', 'prores_ks', '-profile:v', '0', original]);
  const ipc = makeIpc();
  registerFxBakeIpc(ipc, { getFfmpegPath: () => ffmpegStatic, resolveSourcePath: () => original });

  const made = await ipc.invoke('fx:sourceCopy', { folderPath, name: 'c-src', media: {}, start: 1, duration: 1 });
  assert.equal(made.ok, true, made.error);
  const info = require('child_process').spawnSync(ffmpegStatic, ['-hide_banner', '-i', made.path], { encoding: 'utf8' }).stderr;
  assert.match(info, /Video: h264.*1920x1080/);
  assert.match(info, /Duration: 00:00:02\.0/);
  await ipc.invoke('fx:removeSourceCopy', { folderPath, name: 'c-src' });
  assert.equal(fs.existsSync(made.path), false);
  fs.rmSync(folderPath, { recursive: true, force: true });
});
