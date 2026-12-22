import test from 'node:test';
import assert from 'node:assert/strict';
import type { MediaItem } from '../types';
import { toMono } from '../editSound/mediaSound.ts';
import { forgetWords, hearClip, knownWords, type HearDeps } from './hearClip.ts';

const media = { id: 'm', name: 'talk.mp4', type: 'video', url: 'file:///C:/talk.mp4', duration: 900, source: 'upload' } as MediaItem;
const fakes = () => {
  const asked: Array<[number, number]> = [];
  let spent = 0;
  const deps: HearDeps = {
    sound: async (_media, start, seconds) => { asked.push([start, seconds]); return { base64: 'AA', mimeType: 'audio/wav' }; },
    transcribe: async () => ({ transcript: 'hello there world', modelId: 'fake', words: [{ text: 'hello', start: 1, end: 1.4 }, { text: 'there', start: 1.5, end: 1.9 }, { text: 'world', start: 2, end: 2.4 }] }),
    spend: () => { spent += 1; },
  };
  return { deps, asked, spent: () => spent };
};

test('only the used part is sent, and its words come back on the time of the file', async () => {
  forgetWords();
  const { deps, asked, spent } = fakes();
  const heard = await hearClip(media, { from: 40, to: 60 }, deps);
  assert.deepEqual(asked, [[40, 20]]);
  assert.equal(heard.words[0].start, 41);
  assert.equal(spent(), 1);
  await hearClip(media, { from: 45, to: 50 }, deps);
  assert.equal(spent(), 1, 'a piece of a heard part is not asked again');
  assert.equal(knownWords(media, { from: 100, to: 110 }), null);
});

test('a voice clip that knows its word times needs no request', async () => {
  forgetWords();
  const { deps, asked } = fakes();
  await hearClip({ ...media, type: 'audio', wordTimings: [{ text: 'hi', start: 0, end: 1 }] }, { from: 0, to: 3 }, deps);
  assert.equal(asked.length, 0);
});

test('the spending limit stops the request before it is sent; silence is said in words', async () => {
  forgetWords();
  const { deps } = fakes();
  let sent = 0;
  const count = deps.transcribe;
  await assert.rejects(hearClip(media, { from: 0, to: 10 }, { ...deps, transcribe: (audio) => { sent += 1; return count(audio); }, spend: () => { throw new Error('Stopped: limit'); } }), /limit/);
  assert.equal(sent, 0);
  await assert.rejects(hearClip(media, { from: 0, to: 10 }, { ...deps, transcribe: async () => { throw new Error('No speech was found in this audio.'); } }), /No spoken words/);
});

test('sound is made one channel at a lower rate from the right place', () => {
  const left = Float32Array.from({ length: 48000 }, (_, i) => (i < 24000 ? 0 : 1));
  const mono = toMono({ channels: [left, left], sampleRate: 48000 }, 0.25, 0.5);
  assert.equal(mono.length, 8000);
  assert.equal(mono[3990], 0);
  assert.equal(mono[4010], 1);
});
