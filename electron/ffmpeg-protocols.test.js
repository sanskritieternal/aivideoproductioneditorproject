// Audit F-016: the export reads its inputs through local protocols only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { addLocalInput, localOnlyInputs, LOCAL_ONLY_INPUT_OPTION } = require('./ffmpeg-protocols.js');

test('a local input carries the protocol whitelist and then its own options', () => {
  const calls = [];
  const command = { input(file) { calls.push(['input', file]); return this; }, inputOptions(list) { calls.push(['options', list]); return this; } };
  addLocalInput(command, 'C:/p/clip.mp4', ['-loop 1']);
  assert.deepEqual(calls, [['input', 'C:/p/clip.mp4'], ['options', [LOCAL_ONLY_INPUT_OPTION, '-loop 1']]]);
  assert.match(LOCAL_ONLY_INPUT_OPTION, /^-protocol_whitelist file,pipe,fd,crypto,data$/);
  assert.doesNotMatch(LOCAL_ONLY_INPUT_OPTION, /http|tcp|udp|ftp|rtp|rtmp|concat|subfile/);
});

test('every file input of the export handler goes through the whitelist', () => {
  const source = fs.readFileSync(path.join(__dirname, 'ffmpeg-handler.js'), 'utf8');
  const bare = [...source.matchAll(/\.input\(([^)]*)\)/g)].map((match) => match[1]).filter((arg) => !arg.startsWith('`color='));
  // the only .input( calls left are the whitelisted style command and the generated colour source
  assert.deepEqual(bare, ['sourcePath']);
  assert.match(source, /\.input\(sourcePath\)\.inputOptions\(\[LOCAL_ONLY_INPUT_OPTION\]\)/);
});

test('with the whitelist ffmpeg refuses a playlist that names a web address, and without it ffmpeg tries the address', () => {
  const ffmpegStatic = require('ffmpeg-static');
  if (!ffmpegStatic || !fs.existsSync(ffmpegStatic)) return;
  const { spawnSync } = require('node:child_process');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ffmpeg-protocols-'));
  try {
    const playlist = path.join(dir, 'list.m3u8');
    // port 9 on this computer: nothing listens, so nothing leaves the machine even when the address is tried
    fs.writeFileSync(playlist, '#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\nhttp://127.0.0.1:9/x.ts\n#EXT-X-ENDLIST\n');
    const base = ['-hide_banner', '-loglevel', 'error'];
    const limited = spawnSync(ffmpegStatic, [...base, ...LOCAL_ONLY_INPUT_OPTION.split(' '), '-i', playlist, '-f', 'null', '-'], { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(limited.status, 0);
    assert.match(limited.stderr, /not on whitelist/i);
    const open = spawnSync(ffmpegStatic, [...base, '-protocol_whitelist', 'file,pipe,fd,crypto,data,http,tcp', '-i', playlist, '-f', 'null', '-'], { encoding: 'utf8', timeout: 30000 });
    assert.doesNotMatch(open.stderr, /not on whitelist/i, 'the control run should get as far as trying the address');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('localOnlyInputs puts the whitelist before every -i and leaves the rest alone', () => {
  const out = localOnlyInputs(['-y', '-f', 'rawvideo', '-i', 'pipe:0', '-ss', '2', '-i', 'C:/a.wav', '-f', 'lavfi', '-i', 'anullsrc', 'out.mov']);
  assert.deepEqual(out, ['-y', '-f', 'rawvideo', '-protocol_whitelist', 'file,pipe,fd,crypto,data', '-i', 'pipe:0', '-ss', '2', '-protocol_whitelist', 'file,pipe,fd,crypto,data', '-i', 'C:/a.wav', '-f', 'lavfi', '-protocol_whitelist', 'file,pipe,fd,crypto,data', '-i', 'anullsrc', 'out.mov']);
  assert.deepEqual(localOnlyInputs(localOnlyInputs(['-i', 'a'])), localOnlyInputs(['-i', 'a']), 'a second pass adds nothing');
});

test('every place that launches ffmpeg with its own argument list goes through localOnlyInputs', () => {
  const files = ['analysis-tools.js', 'audio-mastering-runtime.js', 'audio-remaster-runtime.js', 'audio-stats.js', 'cut-video.js', 'export-guard.js', 'fx-bake.js', 'nodes-finishing.js',
    'reel-presenter.js', 'sound/mixdown.js', 'stabilize-video.js', 'stickman-render.js', 'strip-audio.js', 'studio-render.js'];
  for (const file of files) {
    const text = fs.readFileSync(path.join(__dirname, file), 'utf8');
    assert.match(text, /localOnlyInputs\(/, `${file} should start ffmpeg through localOnlyInputs`);
  }
});
