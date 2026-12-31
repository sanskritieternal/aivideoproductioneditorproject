import test from 'node:test';
import assert from 'node:assert/strict';
import { keepYours, voiceoverKey } from './keepYours.ts';

test('a default saved elsewhere survives the footer Save, and a change made on screen still wins (audit F-0099)', () => {
  const readAt = { image: 'gemini', video: 'gemini' };
  assert.deepEqual(keepYours(readAt, readAt, { image: 'custom', video: 'gemini' }), { image: 'custom', video: 'gemini' });
  assert.deepEqual(keepYours({ image: 'gemini', video: 'fal' }, readAt, { image: 'custom', video: 'gemini' }), { image: 'custom', video: 'fal' });
});

test('a changed text, voice or format is a different voiceover (audit F-0016)', () => {
  const made = voiceoverKey('Hello', 'm', 'v', 'mp3');
  assert.equal(voiceoverKey(' Hello ', 'm', 'v', 'mp3'), made);
  for (const other of [voiceoverKey('Goodbye', 'm', 'v', 'mp3'), voiceoverKey('Hello', 'n', 'v', 'mp3'), voiceoverKey('Hello', 'm', 'w', 'mp3'), voiceoverKey('Hello', 'm', 'v', 'wav')]) assert.notEqual(other, made);
});
