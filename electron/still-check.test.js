const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { assertStillsReadable, loopedStills } = require('./still-check');

/** The shape still-check reads from a fluent-ffmpeg command. */
const command = (...inputs) => ({ _inputs: inputs.map(([source, ...options]) => ({ source, options: { get: () => options } })) });

test('only looped inputs are checked, each once', () => {
  assert.deepEqual(loopedStills(command(['a.png', '-loop', '1'], ['b.mp4'], ['a.png', '-loop', '1'])), ['a.png']);
});

test('a readable picture passes; a damaged one is named', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'still-check-'));
  try {
    const good = path.join(dir, 'good.png');
    execFileSync(ffmpegPath, ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=red:s=16x16', '-frames:v', '1', good]);
    const broken = path.join(dir, 'broken.png');
    const bytes = fs.readFileSync(good);
    const data = bytes.indexOf('IDAT') + 4;
    bytes.fill(0xff, data, data + 8);
    fs.writeFileSync(broken, bytes);
    await assertStillsReadable(command([good, '-loop', '1']), ffmpegPath);
    await assert.rejects(assertStillsReadable(command([good, '-loop', '1'], [broken, '-loop', '1']), ffmpegPath), (error) => error.stillUnreadable === true && error.message.includes('broken.png'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a render stops on a damaged image overlay and on a damaged brand logo', { timeout: 120000 }, async () => {
  const { renderTimeline } = require('./ffmpeg-handler');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'still-render-'));
  try {
    fs.mkdirSync(path.join(dir, 'media'));
    execFileSync(ffmpegPath, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=320x180:r=25:d=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', path.join(dir, 'media', 'clip.mp4')]);
    const broken = path.join(dir, 'media', 'broken.png');
    fs.writeFileSync(broken, Buffer.from('this is not a picture'));
    const project = {
      mediaItems: [{ id: 'v1', name: 'Clip', type: 'video', url: '', path: 'media/clip.mp4' }],
      timelineTracks: [{ id: 'tv', type: 'video', name: 'V1' }],
      timelineClips: [{ id: 'c1', mediaId: 'v1', trackId: 'tv', start: 0, end: 1, duration: 1, speed: 1, sourceIn: 0, sourceOut: 1, effect: null }],
    };
    const render = (overlays) => renderTimeline(dir, project, {
      width: 320, height: 180, fps: 25, bitrateKbps: 1000, gpuAcceleration: 'off', videoCodec: 'h264', container: 'mp4', bitDepth: 8, colorProfile: 'rec709', filename: 'out.mp4',
      delivery: { outputKind: 'video', audio: { enabled: false }, scaleMode: 'fit', overlays },
    });
    await assert.rejects(render({ image: { enabled: true, path: broken } }), /"broken\.png" could not be read/);
    await assert.rejects(render({ brandLogos: [{ path: broken, corner: 'top-left' }] }), /"broken\.png" could not be read/);
    await render({});
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
