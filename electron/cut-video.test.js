const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const ffmpeg = require('ffmpeg-static');
const { cutVideoFromData } = require('./cut-video');

// Two seconds of red and then two seconds of blue, with a tone.
const makeSource = (dir) => {
  const file = path.join(dir, 'source.mp4');
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=red:s=160x90:r=24:d=2', '-f', 'lavfi', '-i', 'color=blue:s=160x90:r=24:d=2', '-f', 'lavfi', '-i', 'sine=440:d=4',
    '-filter_complex', '[0][1]concat=n=2:v=1[v]', '-map', '[v]', '-map', '2:a', '-g', '240', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', file]);
  return fs.readFileSync(file).toString('base64');
};

test('the part starts at the asked time, has the asked length, and is the same every time', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cut-video-test-'));
  try {
    const data = makeSource(dir);
    const input = { data, mimeType: 'video/mp4', start: 2.5, seconds: 1, ffmpegPath: ffmpeg, tempRoot: dir };
    const [first, second] = await Promise.all([cutVideoFromData(input), cutVideoFromData(input)]);
    assert.equal(first.mimeType, 'video/mp4');
    assert.equal(first.data, second.data, 'the same bytes, so a job that is still running is found again');
    const file = path.join(dir, 'part.mp4');
    fs.writeFileSync(file, Buffer.from(first.data, 'base64'));
    const [red, , blue] = spawnSync(ffmpeg, ['-loglevel', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout;
    assert.ok(blue > 150 && red < 80, 'the first picture is from the blue half, though the only key frame is at 0 s');
    const info = spawnSync(ffmpeg, ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr;
    assert.match(info, /Duration: 00:00:01\.0/);
    assert.match(info, /Audio: aac/);
    assert.deepEqual(fs.readdirSync(dir).filter((name) => /^cut-video-/.test(name)), [], 'no working files are left');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a wrong part, an empty video and a time after the end are refused', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cut-video-test-'));
  try {
    const data = makeSource(dir);
    const base = { data, mimeType: 'video/mp4', ffmpegPath: ffmpeg, tempRoot: dir };
    await assert.rejects(cutVideoFromData({ ...base, start: -1, seconds: 2 }), /not valid/);
    await assert.rejects(cutVideoFromData({ ...base, start: 0, seconds: 0 }), /not valid/);
    await assert.rejects(cutVideoFromData({ ...base, data: '', start: 0, seconds: 1 }), /empty/);
    await assert.rejects(cutVideoFromData({ ...base, start: 60, seconds: 1 }), /no picture|ffmpeg exited/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
