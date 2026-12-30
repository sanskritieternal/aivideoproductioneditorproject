// 0 is a real value: a black-and-white clip stays black and white and a look at 0 % changes nothing (audit F-0029).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const ffmpegStatic = require('ffmpeg-static');
const { renderTimeline } = require('./ffmpeg-handler');

const hasFfmpeg = Boolean(ffmpegStatic) && fs.existsSync(ffmpegStatic);
const W = 320;
const H = 180;

const centre = async (filters, effects) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-zero-'));
  try {
    fs.mkdirSync(path.join(dir, 'media'));
    execFileSync(ffmpegStatic, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `color=c=0xc04020:s=${W}x${H}:r=25:d=1`, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', path.join(dir, 'media', 'a.mp4')]);
    const output = await renderTimeline(dir, {
      mediaItems: [{ id: 'a', name: 'a', type: 'video', url: '', path: 'media/a.mp4' }],
      timelineTracks: [{ id: 'v1', type: 'video', name: 'V1' }],
      timelineClips: [{ id: 'c', mediaId: 'a', trackId: 'v1', start: 0, end: 1, duration: 1, speed: 1, sourceIn: 0, sourceOut: 1, effect: null, filters, effects }],
    }, { width: W, height: H, fps: 25, bitrateKbps: 2000, gpuAcceleration: 'off', videoCodec: 'h264', container: 'mp4', bitDepth: 8, colorProfile: 'rec709', filename: 'out.mp4', delivery: { outputKind: 'video', audio: { enabled: false }, scaleMode: 'fit' } });
    const raw = spawnSync(ffmpegStatic, ['-v', 'error', '-ss', '0.4', '-i', output, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 20 * 1024 * 1024 }).stdout;
    const at = ((H / 2) * W + W / 2) * 3;
    return [raw[at], raw[at + 1], raw[at + 2]];
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
};
const spread = (rgb) => Math.max(...rgb) - Math.min(...rgb);
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 12);

test('saturation 0, brightness 0, a look at 0 % and an effect at 0 % are exported as 0', { skip: !hasFfmpeg, timeout: 180000 }, async () => {
  const plain = await centre(undefined);
  const grey = await centre({ saturate: 0 });
  assert.ok(spread(grey) < 12, `saturation 0 is black and white: ${grey}`);
  const dark = await centre({ brightness: 0 });
  // FFmpeg's eq moves the light only, so a strong colour stays a little: darker than half is what tells it was not read as 100.
  assert.ok(Math.max(...dark) < Math.max(...plain) / 2, `brightness 0 darkens: ${dark} against ${plain}`);
  const noLook = await centre({ lut: 'bleach-bypass', lutIntensity: 0 });
  assert.ok(near(noLook, plain), `look at 0 % changes nothing: ${noLook} against ${plain}`);
  const noEffect = await centre(undefined, [{ id: 'e', effect: 'Grayscale', intensity: 0, enabled: true }]);
  assert.ok(near(noEffect, plain), `effect at 0 % changes nothing: ${noEffect} against ${plain}`);
});
