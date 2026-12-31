import test from 'node:test';
import assert from 'node:assert/strict';

import { characterLinesNote, estimateSpeechSeconds, isNarratorVoice, modelVoiceWarning, shotsToRecord } from './narratorVoice.ts';

const shots = (count: number, extra: Record<string, unknown> = {}) => Array.from({ length: count }, (_, index) => ({ shot: index + 1, voiceoverText: `Line ${index + 1}.`, ...extra }));

test('only lines without a recording are recorded, unless all are redone', () => {
  const list = [{ shot: 1, voiceoverText: 'A' }, { shot: 2, voiceoverText: 'B', voiceoverUrl: 'x.mp3' }, { shot: 3 }, { shot: 4, voiceoverText: '  ' }];
  assert.deepEqual(shotsToRecord(list).map((shot) => shot.shot), [1]);
  assert.deepEqual(shotsToRecord(list, true).map((shot) => shot.shot), [1, 2]);
});

test('many clips spoken by the video model give a warning, few or recorded ones do not', () => {
  assert.match(modelVoiceWarning(shots(31), undefined) || '', /^31 clips will be spoken by the video model/);
  assert.equal(modelVoiceWarning(shots(3), undefined), null);
  assert.equal(modelVoiceWarning(shots(31), 'provider'), null);
  assert.equal(modelVoiceWarning(shots(31), 'none'), null);
  assert.equal(modelVoiceWarning(shots(31, { voiceoverUrl: 'a.mp3' }), 'auto'), null, 'automatic mode uses a recording when there is one');
  assert.match(modelVoiceWarning(shots(10, { voiceoverUrl: 'a.mp3' }), 'model') || '', /^10 clips/);
  assert.match(modelVoiceWarning(shots(10, { voiceSource: 'model' }), 'provider') || '', /^10 clips/, 'a shot can choose the model itself');
});

test('a narrator voice needs a known provider', () => {
  assert.equal(isNarratorVoice({ provider: 'gemini', voice: 'Kore' }), true);
  assert.equal(isNarratorVoice({ provider: 'other' }), false);
  assert.equal(isNarratorVoice(null), false);
});

test('speech length is estimated from the word count', () => {
  assert.equal(estimateSpeechSeconds('one two three four five'), 2);
  assert.equal(estimateSpeechSeconds(''), 0);
});

test('a line said on screen is not recorded by the narrator, also when all are redone', () => {
  const shots = [
    { shot: 1, voiceoverText: 'The farm woke early.', speakerType: 'narrator' },
    { shot: 2, voiceoverText: 'Where is my hat?', speakerType: 'character' },
    { shot: 3, voiceoverText: 'Nobody knew.' },
  ];
  assert.deepEqual(shotsToRecord(shots).map((s) => s.shot), [1, 3]);
  assert.deepEqual(shotsToRecord(shots, true).map((s) => s.shot), [1, 3]);
  assert.match(characterLinesNote(shots), /^1 character line is left out/);
  assert.equal(characterLinesNote(shots.slice(0, 1)), '');
});
