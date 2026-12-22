import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem, TimelineClip, TimelineTrack } from '../types';
import { createLoudness, matchCurves } from './align.ts';
import { cameraAt, cameraProblem, freeTrack, fullStretch, multicamClips, planPieces, sharedStretch, switchTo, tidySwitches, type Camera } from './switches.ts';

const RATE = 8000;
const random = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/** Speech-like sound: bursts of noise with pauses. */
const talk = (seconds: number, seed: number): Float32Array => {
  const next = random(seed);
  const out = new Float32Array(seconds * RATE);
  for (let at = 0; at < out.length;) {
    const length = Math.round((0.08 + next() * 0.4) * RATE);
    const level = next() < 0.3 ? 0 : 0.1 + next() * 0.6;
    for (let i = at; i < Math.min(out.length, at + length); i += 1) out[i] = level * (next() * 2 - 1);
    at += length;
  }
  return out;
};
/** The same event through another microphone: quieter, duller, with its own noise. */
const through = (sound: Float32Array, from: number, seconds: number, gain: number, noise: number, seed: number) => {
  const next = random(seed);
  const out = new Float32Array(Math.round(seconds * RATE));
  let low = 0;
  for (let i = 0; i < out.length; i += 1) { low += 0.4 * ((sound[Math.round(from * RATE) + i] ?? 0) - low); out[i] = gain * low + noise * (next() * 2 - 1); }
  return out;
};
const curve = (samples: Float32Array) => { const loudness = createLoudness(); loudness.add({ channels: [samples], sampleRate: RATE }, 0); return loudness.curve(); };

test('a second camera that began 7.35 s later, quieter and noisier, is found to within 20 ms', () => {
  const event = talk(60, 7);
  const match = matchCurves(curve(through(event, 0, 50, 0.8, 0.001, 1)), curve(through(event, 7.35, 40, 0.1, 0.01, 2)))!;
  assert.ok(Math.abs(match.offset - 7.35) < 0.02, String(match.offset));
  assert.equal(match.sure, 'sure');
});

test('a camera that began earlier gives a negative offset, also with little shared time', () => {
  const event = talk(60, 21);
  const match = matchCurves(curve(through(event, 20, 30, 0.8, 0.001, 1)), curve(through(event, 5, 25, 0.5, 0.005, 2)))!;
  assert.ok(Math.abs(match.offset + 15) < 0.02, String(match.offset));
  assert.notEqual(match.sure, 'unsure');
});

test('two different events are never called sure, and silence gives no answer', () => {
  for (const seed of [3, 4, 5, 6]) assert.notEqual(matchCurves(curve(talk(40, seed)), curve(talk(40, seed + 100)))?.sure, 'sure');
  assert.equal(matchCurves(curve(new Float32Array(RATE * 20)), curve(talk(20, 9))), null);
});

test('sound that comes in parts gives the same curve as in one piece', () => {
  const sound = talk(20, 5);
  const parts = createLoudness();
  parts.add({ channels: [sound.subarray(0, 10 * RATE)], sampleRate: RATE }, 0);
  parts.add({ channels: [sound.subarray(10 * RATE)], sampleRate: RATE }, 10);
  assert.deepEqual(parts.curve(), curve(sound));
});

const cameras: Camera[] = [{ mediaId: 'a', name: 'A', offset: 0, seconds: 60 }, { mediaId: 'b', name: 'B', offset: 5, seconds: 40 }, { mediaId: 'c', name: 'C', offset: -3, seconds: 63 }];

test('the shared part is what all cameras have; without one, everything is offered', () => {
  assert.deepEqual(sharedStretch(cameras), { from: 5, to: 45, all: true });
  assert.deepEqual(fullStretch(cameras), { from: -3, to: 60 });
  assert.equal(sharedStretch([cameras[0], { ...cameras[1], offset: 100 }]).all, false);
});

test('switching: a second press close by corrects the first, and a switch that changes nothing goes', () => {
  let list = switchTo([{ at: 0, camera: 0 }], 10, 1);
  list = switchTo(list, 10.1, 2);
  assert.deepEqual(list, [{ at: 0, camera: 0 }, { at: 10.1, camera: 2 }]);
  assert.deepEqual(switchTo(list, 0, 1)[0], { at: 0, camera: 1 });
  assert.deepEqual(tidySwitches([{ at: 5, camera: 1 }, { at: 0, camera: 1 }]), [{ at: 0, camera: 1 }]);
  assert.equal(cameraAt(list, 9), 0);
  assert.equal(cameraAt(list, 11), 2);
});

test('the pieces follow each other on whole frames, and each shows the same moment of the event', () => {
  const stretch = { from: 5, to: 45 };
  const pieces = planPieces(cameras, [{ at: 5, camera: 0 }, { at: 12.34, camera: 1 }, { at: 20, camera: 2 }], stretch, 25);
  assert.deepEqual(pieces.map((piece) => piece.camera), [0, 1, 2]);
  pieces.forEach((piece, i) => {
    assert.ok(Math.abs(piece.sourceIn + cameras[piece.camera].offset - piece.from) < 1e-9);
    if (i) assert.ok(Math.abs(piece.from - pieces[i - 1].to) < 1e-9);
    assert.ok(Math.abs((piece.from - 5) * 25 - Math.round((piece.from - 5) * 25)) < 1e-6);
  });
});

test('where the chosen camera was not running another one stands in', () => {
  const pieces = planPieces(cameras, [{ at: 0, camera: 1 }], { from: 0, to: 50 }, 25);
  assert.deepEqual(pieces.map(({ camera, from, to, standIn }) => [camera, from, to, Boolean(standIn)]), [[0, 0, 5, true], [1, 5, 45, false], [0, 45, 50, true]]);
});

test('the result is ordinary clips: silent pictures and one sound in step under them', () => {
  const stretch = { from: 5, to: 45 };
  let n = 0;
  const pieces = planPieces(cameras, [{ at: 5, camera: 0 }, { at: 15, camera: 1 }], stretch, 25);
  const clips = multicamClips(cameras, pieces, { mediaId: 'mic', offset: 2, seconds: 100 }, stretch, { at: 100, videoTrackId: 'V1', audioTrackId: 'A1', makeId: () => `c${(n += 1)}` });
  assert.deepEqual(clips.map(({ mediaId, trackId, start, end, sourceIn, volume }) => [mediaId, trackId, start, end, sourceIn, volume]), [['a', 'V1', 100, 110, 5, 0], ['b', 'V1', 110, 140, 10, 0], ['mic', 'A1', 100, 140, 3, 1]]);
});

test('a busy or locked track is not used, and wrong choices are said in words', () => {
  const tracks = [{ id: 'V1', type: 'video' }, { id: 'V2', type: 'video', isLocked: true }, { id: 'V3', type: 'video' }] as TimelineTrack[];
  assert.equal(freeTrack(tracks, [{ trackId: 'V1', start: 0, end: 5 } as TimelineClip], 'video', 4, 9)?.id, 'V3');
  assert.equal(freeTrack(tracks, [], 'audio', 4, 9), undefined);
  const video = (id: string) => ({ id, type: 'video' }) as MediaItem;
  assert.match(cameraProblem([video('a')]), /at least 2/);
  assert.match(cameraProblem('abcdefg'.split('').map(video)), /no more than 6/);
  assert.equal(cameraProblem([video('a'), video('b')]), '');
});
