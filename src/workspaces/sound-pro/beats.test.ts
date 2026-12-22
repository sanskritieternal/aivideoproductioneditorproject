import assert from 'node:assert/strict';
import test from 'node:test';
import { addBeatMarkers, beatsOnTimeline, clipSourceRange, findBeats, removeBeatMarkers } from './beats.ts';
import { soundMatches } from './soundSearch.ts';
import { addMarker } from '../edit-pro/markers.ts';

const RATE = 8000;
let seed = 1;
const noise = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };

/** A kick on each beat and a quieter hat between, over a soft pad. */
const song = (bpm: number, seconds: number, first = 0.3) => {
  const out = new Float32Array(seconds * RATE);
  for (let i = 0; i < out.length; i++) out[i] = 0.03 * Math.sin((2 * Math.PI * 220 * i) / RATE) + 0.003 * noise();
  const hit = (at: number, gain: number, tone: (t: number) => number) => {
    for (let i = 0; i < 0.12 * RATE; i++) { const n = Math.round(at * RATE) + i; if (n < out.length) out[n] += gain * Math.exp(-i / (0.03 * RATE)) * tone(i / RATE); }
  };
  for (let t = first; t < seconds; t += 60 / bpm) { hit(t, 0.8, (s) => Math.sin(2 * Math.PI * 70 * s)); hit(t + 30 / bpm, 0.15, noise); }
  return { channels: [out], sampleRate: RATE };
};

for (const bpm of [84, 100, 120, 128, 150]) {
  test(`finds the beats of a ${bpm} bpm song within 30 ms`, () => {
    const found = findBeats(song(bpm, 20));
    assert.ok(Math.abs((found.bpm ?? 0) - bpm) < 1.5, `bpm ${found.bpm}`);
    const off = found.beats.map((t) => { const x = (t - 0.3) / (60 / bpm); return Math.abs(x - Math.round(x)) * (60 / bpm); });
    assert.ok(Math.max(...off) < 0.03, `worst ${Math.max(...off)}`);
    assert.ok(found.beats.length >= Math.floor((19.7 * bpm) / 60) - 1, `count ${found.beats.length}`);
  });
}

test('silence, steady noise and a very short clip give no beats', () => {
  assert.deepEqual(findBeats({ channels: [new Float32Array(RATE * 10)], sampleRate: RATE }).beats, []);
  assert.deepEqual(findBeats({ channels: [Float32Array.from({ length: RATE * 20 }, () => 0.2 * noise())], sampleRate: RATE }).beats, []);
  assert.deepEqual(findBeats(song(120, 2)).beats, []);
  assert.deepEqual(findBeats({ channels: [], sampleRate: RATE }).beats, []);
});

test('a part of the file is searched on its own, with times from the start of the file', () => {
  const { beats } = findBeats(song(120, 30), 10, 20);
  assert.ok(beats[0] >= 10 && beats[beats.length - 1] < 20);
  assert.ok(beats.every((t) => { const x = (t - 0.3) / 0.5; return Math.abs(x - Math.round(x)) * 0.5 < 0.03; }));
});

test('a beat right at the start of the file or of the trimmed part is found', () => {
  assert.equal(findBeats(song(120, 20, 0)).beats[0], 0);
  assert.ok(Math.abs(findBeats(song(120, 30, 0), 10, 20).beats[0] - 10) < 0.02);
});

test('beats land on the timeline by clip start, in point and speed', () => {
  const clip = { start: 5, end: 7, sourceIn: 10, sourceOut: 14, speed: 2 };
  assert.deepEqual(clipSourceRange(clip), [10, 14]);
  assert.deepEqual(clipSourceRange({ start: 5, end: 7, speed: 2 }), [0, 4]);
  assert.deepEqual(beatsOnTimeline(clip, [9, 10, 11, 12, 13, 14]), [5, 5.5, 6, 6.5]);
  assert.deepEqual(beatsOnTimeline({ start: 0, end: 9 }, [1, 2, 3, 4, 5], 4), [1, 5]);
});

test('adding twice adds nothing new, and removing leaves the user\'s own markers', () => {
  const own = addMarker([], 1, { fps: 24, name: 'Intro' }).markers;
  const once = addBeatMarkers(own, [1, 2, 3], 24);
  assert.equal(once.added, 2, 'the frame with the user marker keeps it');
  assert.equal(addBeatMarkers(once.markers, [1, 2, 3], 24).added, 0);
  assert.deepEqual(removeBeatMarkers(once.markers), own);
});

test('sounds are found by name, description, maker, project, tags and lyrics', () => {
  const sound = { name: 'sfx_1.mp3', prompt: 'Rain on a tin roof', generatedBy: 'ElevenLabs SFX', projectName: 'Monsoon', musicInfo: { provider: 'x', model: 'y', tags: ['lo-fi'], lyrics: 'hello moon' } };
  for (const search of ['', 'SFX_1', 'roof rain', 'elevenlabs', 'monsoon', 'lo-fi', 'moon']) assert.equal(soundMatches(sound, search), true, search);
  assert.equal(soundMatches(sound, 'rain thunder'), false);
  assert.equal(soundMatches({}, 'x'), false);
});
