const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ffmpegPath = require('ffmpeg-static');
const { shownVideoSize } = require('./video-size');
const { parseProbe, probeVideo } = require('./analysis-tools');
const { joinClipsFromData } = require('./join-clips');

const text = (turn, after = '') => `  Duration: 00:00:02.00, start: 0\n  Stream #0:0: Video: h264 (High) (avc1 / 0x31637661), yuv420p, 1920x1080, 30 fps\n    Side data:\n${turn ? `      displaymatrix: rotation of ${turn} degrees\n` : ''}${after}`;

test('a picture turned a quarter is measured as it is shown, one turned half is not swapped', () => {
  for (const turn of ['90.00', '-90.00', '270.00', '-89.99']) assert.deepEqual(shownVideoSize(text(turn)), { width: 1080, height: 1920 }, turn);
  for (const turn of ['', '180.00', '-180.00', '0.00']) assert.deepEqual(shownVideoSize(text(turn)), { width: 1920, height: 1080 }, turn);
  assert.equal(parseProbe(text('-90.00')).width, 1080);
});

test('the turn mark of another track does not count, and a file with no picture has no size', () => {
  assert.deepEqual(shownVideoSize(text('', '  Stream #0:1: Video: mjpeg, yuvj420p, 100x100\n      displaymatrix: rotation of -90.00 degrees\n')), { width: 1920, height: 1080 });
  assert.equal(shownVideoSize('Stream #0:0: Audio: aac'), null);
});

test('a real sideways video is measured upright, and joining clips after it gives an upright film', async (t) => {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) return t.skip('ffmpeg is not installed here');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-turn-'));
  try {
    const flat = path.join(dir, 'flat.mp4');
    const phone = path.join(dir, 'phone #1.mp4');
    execFileSync(ffmpegPath, ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=24:duration=0.5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', flat]);
    execFileSync(ffmpegPath, ['-y', '-v', 'error', '-display_rotation', '-90', '-i', flat, '-c', 'copy', phone]);
    const probe = await probeVideo({ ffmpegPath, filePath: phone, spawn });
    assert.deepEqual([probe.width, probe.height], [180, 320]);
    const clip = { data: fs.readFileSync(phone).toString('base64'), mimeType: 'video/mp4' };
    const joined = await joinClipsFromData({ clips: [clip, clip], ffmpegPath });
    const out = path.join(dir, 'joined.mp4');
    fs.writeFileSync(out, Buffer.from(typeof joined === 'string' ? joined : joined.data || joined.base64, 'base64'));
    assert.deepEqual(shownVideoSize(spawnSync(ffmpegPath, ['-hide_banner', '-i', out], { encoding: 'utf8' }).stderr), { width: 180, height: 320 });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
