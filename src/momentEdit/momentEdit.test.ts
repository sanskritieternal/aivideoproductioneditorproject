import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

import { buildMomentInput, changesPerson, MOMENT_MODEL, momentPrompt, momentUnits, planMoment, putMoment, refusedChange } from './momentPlan.ts';
import { runMoment, type MomentDeps } from './momentRun.ts';
import { priceText } from '../services/priceLine.ts';
import type { MediaItem, TimelineClip } from '../types';

const require = createRequire(import.meta.url);
const ffmpeg = require('ffmpeg-static') as string;
const { cutPart, fitPart } = require('../../electron/moment-edit.js');

const clip = (over: Partial<TimelineClip> = {}) => ({ id: 'c', mediaId: 'm', trackId: 'v1', start: 5, end: 11, speed: 1, duration: 6, sourceIn: 1, sourceOut: 7, effect: null, volume: 0.8, ...over }) as TimelineClip;
const media = { id: 'm', name: 'street.mp4', type: 'video', url: 'blob:m', source: 'upload', duration: 8 } as MediaItem;
const taken = { id: 'new', name: 'new', type: 'video', url: 'blob:n', source: 'generated' } as MediaItem;
let ids = 0;
const makeId = () => `n${(ids += 1)}`;

test('the sent part has a handle on each side, stays inside the file and is at least 2 s', () => {
  const plan = planMoment(clip(), 7, 9, 24, 8);
  assert.deepEqual([plan.start, plan.seconds, plan.sendStart, plan.sendSeconds, plan.lead, plan.problem], [3, 2, 2, 4, 1, '']);
  const early = planMoment(clip({ sourceIn: 0, sourceOut: 6 }), 5, 5.5, 24, 8);
  assert.deepEqual([early.sendStart, early.lead, early.sendSeconds, early.problem], [0, 0, 2, '']);
  const fast = planMoment(clip({ speed: 2, end: 8 }), 6, 7, 24, 8);
  assert.deepEqual([fast.start, fast.seconds], [3, 2]);
  assert.match(planMoment(clip(), 7, 7.1, 24, 8).problem, /quarter/);
  assert.match(planMoment(clip({ end: 60, sourceIn: 0, sourceOut: 55 }), 5, 40, 24, 60).problem, /shorter/);
  assert.match(planMoment(clip({ sourceIn: 0, sourceOut: 1, end: 6 }), 5, 6, 24, 1).problem, /shorter than 2/);
});

test('the price is that of the seconds in and out together', () => {
  assert.match(priceText({ provider: 'fal', kind: 'video', model: MOMENT_MODEL.priceModel, units: momentUnits(4, '720p') }), /about \$2\.22/);
  assert.ok(momentUnits(4, '480p') < 4 && momentUnits(4, '1080p') > 19);
});

test('watermarks, logos and face swaps are refused; a changed person needs the question', () => {
  for (const text of ['Remove the watermark', 'erase the logo in the corner', 'वॉटरमार्क हटा दो', 'વોટરમાર્ક કાઢી નાખો']) assert.match(refusedChange('other', text), /not removed/, text);
  assert.match(refusedChange('remove-object', 'the Veo watermark'), /not removed/);
  for (const text of ['swap the face with my brother', 'replace her face', 'make him look like a famous actor', 'चेहरा बदल दो']) assert.match(refusedChange('other', text), /not swapped/, text);
  for (const text of ['Warm evening light', 'Remove the red car', 'It starts to rain', 'Light on the face from the left']) assert.equal(refusedChange('light', text), '', text);
  assert.ok(changesPerson('remove-person', 'on the left') && changesPerson('other', 'give the woman a red dress') && changesPerson('other', 'आदमी हटा दो') && changesPerson('light', 'x', true));
  assert.ok(!changesPerson('light', 'Warm evening light') && !changesPerson('remove-object', 'the red car') && !changesPerson('other', 'there is mist over the hedge'));
});

test('the request uses only the documented names', () => {
  assert.deepEqual(Object.keys(buildMomentInput({ videoUrl: 'https://x/v.mp4', prompt: 'p', size: '720p' })).sort(), ['aspect_ratio', 'duration', 'generate_audio', 'prompt', 'resolution', 'task', 'video_urls']);
  assert.match(momentPrompt('light', 'warm light.'), /^Change only the light in @Video1: warm light\. Keep everything else/);
});

test('the clip becomes: original, new part, original; a clip that changed meanwhile is left alone', () => {
  const original = clip({ transitionOut: { type: 'fade', duration: 0.5 } as never });
  const other = clip({ id: 'x', trackId: 'v2' });
  const on = { clipId: 'c', mediaId: 'm', speed: 1, start: 3, seconds: 2 };
  const next = putMoment([original, other], on, taken, makeId)!;
  assert.deepEqual(next.map((entry) => [entry.mediaId, entry.start, entry.end, entry.sourceIn, Boolean(entry.transitionOut)]), [['m', 5, 7, 1, false], ['new', 7, 9, 0, false], ['m', 9, 11, 5, true], ['m', 5, 11, 1, false]]);
  assert.equal(next[0].id, 'c');
  assert.equal(new Set(next.map((entry) => entry.id)).size, 4);
  assert.equal(next[1].volume, 0.8);
  assert.equal(putMoment([clip({ start: 20, end: 26 })], on, taken, makeId)![1].start, 22, 'a moved clip is found by its place in the file');
  assert.equal(putMoment([clip({ sourceIn: 4, sourceOut: 7, end: 8 })], on, taken, makeId), null);
  assert.equal(putMoment([], on, taken, makeId), null);
  const whole = putMoment([clip()], { ...on, start: 1, seconds: 6 }, taken, makeId)!;
  assert.deepEqual(whole.map((entry) => [entry.id, entry.mediaId]), [['c', 'new']]);
});

test('nothing is sent when something is missing, and an answer of another length is kept but not put in', async () => {
  const sent: string[] = [];
  const deps: MomentDeps = {
    bridge: { cut: async () => ({ ok: true, bytes: new Uint8Array(9) }), fit: async () => ({ ok: false, wrongLength: true, error: 'Too long.' }) },
    hasAccess: () => true, load: async () => new Blob(['x'], { type: 'video/mp4' }), upload: async () => { sent.push('upload'); return 'https://x/in.mp4'; },
    run: async (_endpoint, input) => { sent.push(String(input.task)); return 'https://x/out.mp4'; }, keep: () => 'blob:kept', record: (units) => { sent.push(`paid ${units.toFixed(1)}`); },
  };
  const base = { media, plan: planMoment(clip(), 7, 9, 24, 8), size: '720p' as const };
  await assert.rejects(runMoment({ ...base, kind: 'remove-person', instruction: 'the man behind' }, deps), /who is in the video/);
  await assert.rejects(runMoment({ ...base, kind: 'other', instruction: 'remove the logo' }, deps), /not removed/);
  await assert.rejects(runMoment({ ...base, kind: 'light', instruction: 'evening light' }, { ...deps, bridge: undefined }), /desktop app/);
  await assert.rejects(runMoment({ ...base, kind: 'light', instruction: 'evening light' }, { ...deps, bridge: { ...deps.bridge!, cut: async () => ({ ok: false, error: 'bad file' }) } }), /Nothing was sent/);
  assert.deepEqual(sent, []);
  const result = await runMoment({ ...base, kind: 'light', instruction: 'evening light' }, deps);
  assert.deepEqual(sent, ['upload', 'editing', 'paid 8.0']);
  assert.equal(result.fits, false);
  assert.match(result.note, /Media Bin/);
  assert.equal(result.item.duration, 4);
});

const hashes = (file: string, start: number, seconds: number) => execFileSync(ffmpeg, ['-loglevel', 'error', '-ss', String(start), '-i', file, '-t', String(seconds), '-map', '0:v:0', '-f', 'framemd5', '-'], { encoding: 'utf8' })
  .split(/\r?\n/).filter((line) => line && !line.startsWith('#')).map((line) => line.split(',').pop()!.trim());

test('real ffmpeg: every decoded frame outside the chosen part is the frame of the original, and no frame is lost', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moment-test-'));
  try {
    const file = path.join(dir, 'street.mp4');
    execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=24:d=8', '-f', 'lavfi', '-i', 'sine=440:d=8', '-g', '100', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', file]);
    const whole = clip({ start: 0, end: 8, sourceIn: 0, sourceOut: 8 });
    const plan = planMoment(whole, 3, 5, 24, 8);
    const source = { filePath: file };
    const part = await cutPart({ ffmpegPath: ffmpeg, source, start: plan.sendStart, seconds: plan.sendSeconds, tempRoot: dir });
    assert.deepEqual([part.width, part.height, part.fps], [854, 480, 24]);
    // What a model would give back: another size, another frame rate, a slightly other length, and colours turned round.
    fs.writeFileSync(path.join(dir, 'sent.mp4'), part.bytes);
    execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', path.join(dir, 'sent.mp4'), '-vf', 'negate,scale=1280:720,setpts=PTS*1.02,fps=30', '-pix_fmt', 'yuv420p', path.join(dir, 'answer.mp4')]);
    const edited = { bytes: fs.readFileSync(path.join(dir, 'answer.mp4')), mimeType: 'video/mp4' };
    const made = await fitPart({ ffmpegPath: ffmpeg, source, edited, start: plan.start, seconds: plan.seconds, lead: plan.lead, sentSeconds: plan.sendSeconds, tempRoot: dir });
    assert.equal(made.ok, true, made.error);
    assert.equal(made.frames, 48);
    const take = path.join(dir, 'take.mp4');
    fs.writeFileSync(take, made.bytes);
    const info = execFileSync(ffmpeg, ['-hide_banner', '-i', take, '-f', 'null', '-'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(info, '');

    const pieces = putMoment([whole], { clipId: 'c', mediaId: 'm', speed: 1, start: plan.start, seconds: plan.seconds }, taken, makeId)!;
    const before = hashes(file, 0, 8);
    const after = pieces.flatMap((entry) => hashes(entry.mediaId === 'm' ? file : take, entry.sourceIn!, entry.end - entry.start));
    assert.equal(before.length, 192);
    assert.equal(after.length, 192, 'no frame is lost or doubled');
    assert.deepEqual(after.slice(0, 72), before.slice(0, 72));
    assert.deepEqual(after.slice(120), before.slice(120));
    assert.ok(after.slice(72, 120).every((hash, i) => hash !== before[72 + i]), 'inside, every frame is new');

    // The middle is the changed picture at the same moment: turned back, it looks like the original frame.
    const grey = (path_: string, at: number, filter: string) => execFileSync(ffmpeg, ['-loglevel', 'error', '-ss', String(at), '-i', path_, '-frames:v', '1', '-vf', `${filter}scale=32:18,format=gray`, '-f', 'rawvideo', '-']);
    const a = grey(take, 1, 'negate,');
    const b = grey(file, 4, '');
    assert.ok(a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length < 12, 'the same moment');

    const long = await fitPart({ ffmpegPath: ffmpeg, source, edited: { bytes: fs.readFileSync(file) }, start: plan.start, seconds: plan.seconds, lead: plan.lead, sentSeconds: plan.sendSeconds, tempRoot: dir });
    assert.deepEqual([long.ok, long.wrongLength], [false, true]);
    assert.deepEqual(fs.readdirSync(dir).filter((name) => name.startsWith('moment-edit-')), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
