// The title pictures the page drew are laid over the export on exactly their frames, and those titles are not drawn twice (audit F-0030).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const ffmpegStatic = require('ffmpeg-static');
const { renderTimeline } = require('./ffmpeg-handler');
const { readTitleLayer } = require('./title-layer');

const hasFfmpeg = Boolean(ffmpegStatic) && fs.existsSync(ffmpegStatic);
const run = (args) => execFileSync(ffmpegStatic, ['-hide_banner', '-loglevel', 'error', '-y', ...args]);
const W = 320;
const H = 180;

test('a title layer moves over the picture frame by frame and replaces the plain title', { skip: !hasFfmpeg, timeout: 180000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-titles-'));
  try {
    fs.mkdirSync(path.join(dir, 'media'));
    fs.mkdirSync(path.join(dir, 'renders', 'fx'), { recursive: true });
    run(['-f', 'lavfi', '-i', `color=c=blue:s=${W}x${H}:r=25:d=2`, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', path.join(dir, 'media', 'blue.mp4')]);
    // Transparent pictures with a white square: left, right, and nothing.
    const picture = (name, x) => {
      const file = path.join(dir, 'renders', 'fx', `${name}.png`);
      run(['-f', 'lavfi', '-i', `color=c=black:s=${W}x${H},format=rgba,colorchannelmixer=aa=0${x === null ? '' : `,drawbox=x=${x}:y=70:w=40:h=40:color=white:t=fill:replace=1`}`, '-frames:v', '1', file]);
      return file;
    };
    const titleLayer = { startFrame: 25, fps: 25, images: [picture('left', 40), picture('right', 240), picture('none', null)], runs: [[0, 5], [1, 5], [2, 5]], clipIds: ['t'] };
    const output = await renderTimeline(dir, {
      mediaItems: [{ id: 'blue', name: 'blue', type: 'video', url: '', path: 'media/blue.mp4' }, { id: 'title', name: 'title', type: 'image', url: '' }],
      timelineTracks: [{ id: 'v1', type: 'video', name: 'V1' }, { id: 'v2', type: 'video', name: 'V2' }],
      timelineClips: [
        { id: 'b', mediaId: 'blue', trackId: 'v1', start: 0, end: 2, duration: 2, speed: 1, sourceIn: 0, sourceOut: 2, effect: null },
        // Would be drawn by drawtext across the middle if the layer did not take its place.
        { id: 't', mediaId: 'title', trackId: 'v2', start: 1, end: 1.6, duration: 0.6, textConfig: { content: 'MMMMMMMM', font: 'Arial', size: 200, color: '#ff0000', position: 'center' } },
      ],
      titleLayer,
    }, { width: W, height: H, fps: 25, bitrateKbps: 4000, gpuAcceleration: 'off', videoCodec: 'h264', container: 'mp4', bitDepth: 8, colorProfile: 'rec709', filename: 'out.mp4', delivery: { outputKind: 'video', audio: { enabled: false }, scaleMode: 'fit' } });
    const frame = (n) => spawnSync(ffmpegStatic, ['-v', 'error', '-i', output, '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 20 * 1024 * 1024 }).stdout;
    const at = (raw, x, y) => [raw[(y * W + x) * 3], raw[(y * W + x) * 3 + 1], raw[(y * W + x) * 3 + 2]];
    const white = (rgb) => rgb.every((v) => v > 200);
    const blue = (rgb) => rgb[2] > 180 && rgb[0] < 60 && rgb[1] < 60;
    for (const [n, left, right] of [[24, false, false], [25, true, false], [29, true, false], [30, false, true], [34, false, true], [35, false, false]]) {
      const raw = frame(n);
      assert.equal(white(at(raw, 60, 90)), left, `frame ${n} left`);
      assert.equal(white(at(raw, 260, 90)), right, `frame ${n} right`);
      assert.ok(blue(at(raw, 160, 90)), `frame ${n}: no second copy of the title in the middle: ${at(raw, 160, 90)}`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a layer that names a file outside the bake folder is refused', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avpe-titles-'));
  try {
    const outside = path.join(dir, 'secret.png');
    fs.writeFileSync(outside, 'x');
    assert.throws(() => readTitleLayer(dir, { startFrame: 0, fps: 25, images: [outside], runs: [[0, 1]], clipIds: [] }), /cannot be read/);
    assert.equal(readTitleLayer(dir, undefined), null);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
