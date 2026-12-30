// Audit WP-42: putting a take in use changes the shot the same way from every page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { takeInUseIndex, takesOf, withTakeInUse, withVoiceover } from './shotTakes.ts';
import type { ShotPrompt } from '../types';

const shot = { shot: 1, imageUrl: 'c', imageVersions: ['a', 'b'], videoUrl: 'v1', videoVersions: ['v1', 'v2'] } as ShotPrompt;

test('the picture on the shot is one of the takes, also when the list does not hold it', () => {
  assert.deepEqual(takesOf(shot, 'image'), ['a', 'b', 'c']);
  assert.equal(takeInUseIndex(shot, 'image'), 2);
});

test('using a take sets the shot, its list and its number, and keeps the others', () => {
  assert.deepEqual({ ...withTakeInUse(shot, 'video', 'v2') }, { ...shot, videoUrl: 'v2', selectedVideoIndex: 1 });
  const picture = withTakeInUse(shot, 'image', 'a');
  assert.deepEqual([picture.imageUrl, picture.selectedVersionIndex, picture.imageVersions], ['a', 0, ['a', 'b', 'c']]);
});

test('a new voice-over joins the takes, with the one it replaces (audit F-0375)', () => {
  const first = withVoiceover({ shot: 1, voiceoverUrl: 'old' } as ShotPrompt, 'new');
  assert.deepEqual(first, { voiceoverUrl: 'new', voiceoverVersions: ['old', 'new'], selectedVoiceoverIndex: 1 });
  assert.deepEqual(withVoiceover({ shot: 1, ...first } as ShotPrompt, 'old').selectedVoiceoverIndex, 0);
});
