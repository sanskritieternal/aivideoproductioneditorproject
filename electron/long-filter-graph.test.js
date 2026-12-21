// A very long filter graph (a timeline of twenty clips or more) is passed to ffmpeg as a file, not on the command line (ENAMETOOLONG).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegStatic = require('ffmpeg-static');
const { spillLongFilterGraph, runDeliveryCommand } = require('./ffmpeg-handler');

const longGraph = (links) => `[0:v]${Array.from({ length: links }, () => 'null').join(',')}[out]`;

test('a long graph moves to a file and the map option stays; a short one is left alone', () => {
  const long = ffmpeg().input('color=c=black:s=64x64:d=1').inputFormat('lavfi').complexFilter(longGraph(4000), ['out']);
  const file = spillLongFilterGraph(long);
  try {
    assert.ok(file && fs.existsSync(file));
    assert.equal(fs.readFileSync(file, 'utf8'), longGraph(4000));
    const args = long._getArguments();
    assert.ok(!args.includes('-filter_complex'));
    assert.equal(args[args.indexOf('-filter_complex_script') + 1], file);
    assert.ok(args.includes('-map') && args.includes('[out]'));
  } finally { if (file) fs.rmSync(file, { force: true }); }
  const short = ffmpeg().input('color=c=black:s=64x64:d=1').inputFormat('lavfi').complexFilter(longGraph(10), ['out']);
  assert.equal(spillLongFilterGraph(short), null);
  assert.ok(short._getArguments().includes('-filter_complex'));
});

test('ffmpeg renders with a graph read from the file, and the file is removed afterwards', { skip: !ffmpegStatic || !fs.existsSync(ffmpegStatic) }, async (context) => {
  ffmpeg.setFfmpegPath(ffmpegStatic);
  const out = path.join(os.tmpdir(), `longgraph-${Date.now()}.mp4`);
  const before = fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('filtergraph-')).length;
  const cmd = ffmpeg().input('color=c=blue:s=64x64:r=10:d=1').inputFormat('lavfi').complexFilter(longGraph(5000), ['out'])
    .outputOptions(['-an', '-pix_fmt', 'yuv420p']).output(out);
  try {
    await runDeliveryCommand(cmd, { durationSeconds: 1, onProgress: () => {}, meta: {}, sentinelPath: null });
  } catch (error) {
    // Some ffmpeg builds (the one on the Ubuntu CI runner) have no lavfi test source; the graph-file behaviour is then not testable here.
    if (/lavfi is not available/i.test(String(error && error.message))) { context.skip('this ffmpeg has no lavfi input'); return; }
    throw error;
  }
  try {
    assert.ok(fs.statSync(out).size > 500);
    assert.equal(fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith('filtergraph-')).length, before, 'the graph file is deleted');
  } finally { fs.rmSync(out, { force: true }); }
});
