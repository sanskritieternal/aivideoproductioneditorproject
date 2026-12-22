import test from 'node:test';
import assert from 'node:assert/strict';
import { VOICE_PROFILE_ENGINES, lockVoice, withReference, type CharacterVoiceProfile } from './characterVoice.ts';
import { engineProblem, legacyPatchForPick, switchEngine, withModel, withVoice, type VoiceEnvironment } from './characterVoicePicker.ts';

const NOW = '2026-12-09T10:00:00.000Z';
const ready: VoiceEnvironment = { keys: { gemini: true, elevenlabs: true, replicate: true, sarvam: true }, desktop: () => true, azureReady: true, customProblem: null };
const profile = (extra: Partial<CharacterVoiceProfile> = {}): CharacterVoiceProfile => ({ ...lockVoice({ engine: 'edge', voice: 'hi-IN-SwaraNeural', rate: 10, pitch: -5, volume: 3 }, {}, NOW), ...extra });

test('every engine the Voice page has is one the picker can switch to, each with a starting voice', () => {
  for (const engine of VOICE_PROFILE_ENGINES) {
    const made = switchEngine(undefined, engine, NOW);
    assert.equal(made?.engine, engine);
    assert.equal(typeof made?.voice, 'string');
  }
  assert.equal(switchEngine(undefined, 'gemini', NOW)?.voice, 'Kore');
  assert.equal(switchEngine(undefined, 'edge', NOW)?.voice, 'en-US-AriaNeural');
  assert.equal(switchEngine(undefined, 'elevenlabs', NOW)?.voice, '', 'an ElevenLabs voice is the user\'s own id: there is no default');
});

test('an engine that is not one of the eight changes nothing', () => {
  const before = profile();
  assert.equal(switchEngine(before, 'espeak', NOW), before);
  assert.equal(switchEngine(undefined, '', NOW), undefined);
});

test('choosing the same engine again keeps the voice, the tuning and the model', () => {
  const before = profile({ engine: 'elevenlabs', voice: 'abc', model: 'eleven_v3' });
  assert.equal(switchEngine(before, 'elevenlabs', NOW), before);
});

test('a new engine keeps speed, pitch, volume and the reference voice, and drops what belonged to the old voice', () => {
  const reference = { version: 1, embedding: [0.1, 0.2], seconds: 12, model: 'm', madeAt: NOW } as never;
  const cloned = withReference(profile({ engine: 'elevenlabs', voice: 'abc', model: 'eleven_v3', clone: { provider: 'elevenlabs', voiceId: 'abc', sampleCount: 3, sampleSeconds: 60, requiresVerification: false, libraryMatch: false }, consent: { basis: 'own', at: NOW } }), reference);
  const moved = switchEngine(cloned, 'gemini', NOW)!;
  assert.equal(moved.engine, 'gemini');
  assert.equal(moved.voice, 'Kore');
  assert.deepEqual([moved.rate, moved.pitch, moved.volume], [10, -5, 3]);
  assert.equal(moved.reference, cloned.reference);
  assert.equal(moved.clone, undefined);
  assert.equal(moved.consent, undefined);
  assert.equal(moved.model, undefined);
});

test('another voice drops the clone note, the same voice changes nothing, and the text is cut to what the profile accepts', () => {
  const cloned = profile({ engine: 'elevenlabs', voice: 'abc', clone: { provider: 'elevenlabs', voiceId: 'abc', sampleCount: 1, sampleSeconds: 30, requiresVerification: false, libraryMatch: false }, consent: { basis: 'own', at: NOW } });
  assert.equal(withVoice(cloned, 'abc'), cloned);
  const other = withVoice(cloned, 'xyz');
  assert.equal(other.voice, 'xyz');
  assert.equal(other.clone, undefined);
  assert.equal(other.consent, undefined);
  assert.equal(withVoice(profile(), 'x'.repeat(500)).voice.length, 200);
});

test('the ElevenLabs model is set and cleared, and no other engine has one', () => {
  const eleven = profile({ engine: 'elevenlabs', voice: 'abc' });
  assert.equal(withModel(eleven, ' eleven_v3 ').model, 'eleven_v3');
  assert.equal('model' in withModel(withModel(eleven, 'eleven_v3'), '  '), false);
  const edge = profile();
  assert.equal(withModel(edge, 'eleven_v3'), edge);
});

test('each engine says what is missing, and says nothing when it is ready', () => {
  for (const engine of VOICE_PROFILE_ENGINES) assert.equal(engineProblem(engine, ready), null, engine);
  const none: VoiceEnvironment = { keys: { gemini: false, elevenlabs: false, replicate: false }, desktop: () => false, azureReady: false, customProblem: 'Add a voice server.' };
  assert.match(engineProblem('edge', none)!, /desktop app/);
  assert.match(engineProblem('windows', none)!, /desktop app/);
  assert.match(engineProblem('local', none)!, /desktop app/);
  assert.match(engineProblem('azure', { ...none, desktop: () => true })!, /Azure Speech key/);
  assert.match(engineProblem('gemini', none)!, /Gemini key/);
  assert.match(engineProblem('elevenlabs', none)!, /ElevenLabs key/);
  assert.match(engineProblem('minimax', none)!, /Replicate key/);
  assert.match(engineProblem('sarvam', none)!, /Sarvam key/);
  assert.equal(engineProblem('custom', none), 'Add a voice server.');
});

test('an ElevenLabs pick writes the old id and model, an empty one clears them, and another engine leaves them alone', () => {
  assert.deepEqual(legacyPatchForPick(profile({ engine: 'elevenlabs', voice: ' abc ', model: 'eleven_v3' })), { elevenLabsVoiceId: 'abc', elevenLabsModelId: 'eleven_v3' });
  assert.deepEqual(legacyPatchForPick(profile({ engine: 'elevenlabs', voice: '' })), { elevenLabsVoiceId: undefined, elevenLabsModelId: undefined });
  assert.deepEqual(legacyPatchForPick(profile()), {});
});
