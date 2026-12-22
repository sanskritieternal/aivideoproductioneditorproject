const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const ffmpegPath = require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');

const { measurePacing, readSound, readFrame, RATE } = require('./pacing-measure');

const make = (seconds, at) => Int16Array.from({ length: seconds * RATE }, (_, i) => Math.round(32767 * at(i / RATE)));
/** Syllables: a buzzing voice whose pitch glides, four times a second, with short gaps. */
const voice = (t) => {
  const phase = (t * 4) % 1;
  if (phase > 0.7) return 0;
  const f = 130 + 40 * Math.sin(2 * Math.PI * 0.7 * t);
  let sum = 0;
  for (let k = 1; k <= 6; k += 1) sum += Math.sin(2 * Math.PI * k * (130 * t - (40 / (2 * Math.PI * 0.7)) * Math.cos(2 * Math.PI * 0.7 * t))) / k;
  return 0.12 * Math.sin((Math.PI * phase) / 0.7) * sum * (f > 0 ? 1 : 0);
};
const chord = (t) => 0.1 * (Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 277.2 * t) + Math.sin(2 * Math.PI * 329.6 * t));
let seed = 7;
const noise = () => { seed = (seed * 16807) % 2147483647; return 0.1 * ((seed / 2147483647) * 2 - 1); };

test('talking is found where a voice is, and not in quiet, noise or a held chord', async () => {
  const mixed = await readSound(make(12, (t) => (t >= 4 && t < 8 ? voice(t) : 0)));
  assert.equal(mixed.talk.length, 1);
  assert.ok(Math.abs(mixed.talk[0].start - 4) < 0.3 && Math.abs(mixed.talk[0].end - 8) < 0.5, JSON.stringify(mixed.talk));
  assert.deepEqual((await readSound(make(6, chord))).talk, []);
  assert.deepEqual((await readSound(make(6, noise))).talk, []);
  assert.deepEqual((await readSound(make(6, () => 0))).talk, []);
});

test('pitch and loudness of one piece are right', () => {
  const tone = readFrame(make(1, (t) => 0.5 * Math.sin(2 * Math.PI * 200 * t)), 0);
  assert.ok(Math.abs(tone.pitch - 200) < 6, String(tone.pitch));
  assert.ok(Math.abs(tone.db - -9.03) < 0.3, String(tone.db));
});

const clip = (dir, name, sound) => {
  const file = path.join(dir, name);
  const run = spawnSync(ffmpegPath, ['-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=red:s=320x240:r=25:d=2', '-f', 'lavfi', '-i', 'color=c=blue:s=320x240:r=25:d=2', '-f', 'lavfi', '-i', 'color=c=green:s=320x240:r=25:d=2',
    ...(sound ? ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=4,apad=whole_dur=6'] : []),
    '-filter_complex', '[0][1][2]concat=n=3:v=1:a=0[v]', '-map', '[v]', ...(sound ? ['-map', '3:a'] : []), '-pix_fmt', 'yuv420p', file], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return file;
};

test('a real file gives cuts, loudness steps and quiet; a file without sound says so', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pacing-'));
  try {
    const out = await measurePacing({ ffmpegPath, filePath: clip(dir, 'sound.mp4', true) });
    assert.equal(out.ok, true);
    assert.deepEqual(out.cuts.map(Math.round), [2, 4]);
    assert.equal(out.hasSound, true);
    assert.ok(Math.abs(out.levels.length * out.step - 6) < 0.3);
    assert.ok(out.levels[10] > -30 && out.levels[out.levels.length - 5] < -80);
    const mute = await measurePacing({ ffmpegPath, filePath: clip(dir, 'mute.mp4', false) });
    assert.deepEqual([mute.ok, mute.hasSound, mute.talk, mute.cuts.length], [true, false, [], 2]);
    await assert.rejects(measurePacing({ ffmpegPath, filePath: path.join(dir, 'gone.mp4') }), /gone/);
    await assert.rejects(measurePacing({ ffmpegPath, filePath: 'https://example.com/a.mp4' }), /Choose the video file/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
