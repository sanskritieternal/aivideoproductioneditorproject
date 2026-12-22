const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { EventEmitter } = require('events');
const { joinClipsFromData, buildJoinArgs } = require('./join-clips');

/** A fake ffmpeg: "-i file" with no output prints the streams (audio unless the file index is silent); a real run writes the output file. */
const fakeSpawn = (silentIndexes = []) => {
  const calls = [];
  const spawn = (binary, args) => {
    const child = new EventEmitter();
    child.stderr = new EventEmitter();
    calls.push(args);
    setImmediate(() => {
      if (args.includes('-hide_banner')) {
        const file = args[args.indexOf('-i') + 1];
        const index = Number(/part(\d+)/.exec(file)[1]);
        child.stderr.emit('data', `Duration: 00:00:02.00, start: 0\nStream #0:0: Video: h264 (High), yuv420p, 640x360, 24 fps\n${silentIndexes.includes(index) ? '' : 'Stream #0:1: Audio: aac\n'}`);
      } else fs.writeFileSync(args[args.length - 1], 'joined video');
      child.emit('close', 0);
    });
    return child;
  };
  spawn.calls = calls;
  return spawn;
};

const clip = (text) => ({ data: Buffer.from(text).toString('base64'), mimeType: 'video/mp4' });
const info = (audio, seconds, width = 640, height = 360) => ({ audio, seconds, width, height });

test('two clips with sound are joined, re-encoded, and cut to the wanted length', async () => {
  const spawn = fakeSpawn();
  const result = await joinClipsFromData({ clips: [clip('a'), clip('b')], seconds: 12, ffmpegPath: 'ffmpeg', spawn });
  assert.equal(result.ok, true);
  assert.equal(Buffer.from(result.data, 'base64').toString(), 'joined video');
  const last = spawn.calls.at(-1);
  assert.ok(last.includes('libx264') && last.includes('aac'));
  assert.equal(last[last.indexOf('-t') + 1], '12');
  assert.match(last[last.indexOf('-filter_complex') + 1], /concat=n=2:v=1:a=1/);
});

test('a clip with no sound gets silence as long as itself when another has sound; every piece is scaled to the first', () => {
  const args = buildJoinArgs({ files: ['a.mp4', 'b.mp4', 'c.mp4'], infos: [info(true, 2), info(false, 3, 480, 270), info(true, 2)], seconds: 0, output: 'out.mp4' });
  const graph = args[args.indexOf('-filter_complex') + 1];
  assert.match(graph, /anullsrc=r=44100:cl=stereo,atrim=duration=3\[a1\]/);
  assert.match(graph, /\[1:v\]scale=640:360/);
  assert.match(graph, /concat=n=3:v=1:a=1/);
  assert.equal(args.includes('-t'), false, 'no length given: no cut');
});

test('no clip has sound: the joined clip has none either', () => {
  const args = buildJoinArgs({ files: ['a.mp4', 'b.mp4'], infos: [info(false, 2), info(false, 3)], seconds: 5, output: 'out.mp4' });
  assert.match(args[args.indexOf('-filter_complex') + 1], /a=0\[outv\]/);
  assert.equal(args.includes('aac'), false);
});

test('fewer than two clips, an empty clip or too many clips are refused', async () => {
  await assert.rejects(joinClipsFromData({ clips: [clip('a')], ffmpegPath: 'ffmpeg', spawn: fakeSpawn() }), /at least two/);
  await assert.rejects(joinClipsFromData({ clips: [clip('a'), { data: '', mimeType: 'video/mp4' }], ffmpegPath: 'ffmpeg', spawn: fakeSpawn() }), /empty/);
  await assert.rejects(joinClipsFromData({ clips: Array.from({ length: 13 }, () => clip('a')), ffmpegPath: 'ffmpeg', spawn: fakeSpawn() }), /At most/);
});

test('an ffmpeg failure is reported', async () => {
  const failing = () => {
    const child = new EventEmitter();
    child.stderr = new EventEmitter();
    setImmediate(() => { child.stderr.emit('data', 'Duration: 00:00:02.00\nStream #0:0: Video: h264, yuv420p, 640x360\nboom'); child.emit('close', 1); });
    return child;
  };
  // The probe step also uses the failing process; it collects what was printed, so the failure surfaces at the join step.
  await assert.rejects(joinClipsFromData({ clips: [clip('a'), clip('b')], ffmpegPath: 'ffmpeg', spawn: failing }), /ffmpeg exited with 1/);
});

test('pieces keep their exact lengths and the sound of the original goes over the whole (character swap)', async () => {
  const spawn = fakeSpawn();
  await joinClipsFromData({ clips: [{ ...clip('a'), seconds: 4.5 }, { ...clip('b'), seconds: 3 }], fps: 30, soundFrom: clip('film'), ffmpegPath: 'ffmpeg', spawn });
  const args = spawn.calls.at(-1);
  const graph = args[args.indexOf('-filter_complex') + 1];
  assert.match(graph, /fps=30,tpad=stop_mode=clone:stop_duration=4\.5,trim=duration=4\.5/);
  assert.match(graph, /concat=n=2:v=1:a=0/);
  assert.ok(args.includes('2:a:0?') && args.includes('aac'));
});

test('one changed clip can still be given the original sound', async () => {
  const spawn = fakeSpawn();
  assert.equal((await joinClipsFromData({ clips: [{ ...clip('a'), seconds: 5 }], soundFrom: clip('film'), ffmpegPath: 'ffmpeg', spawn })).ok, true);
});
