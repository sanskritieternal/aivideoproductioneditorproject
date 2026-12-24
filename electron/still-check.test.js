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
