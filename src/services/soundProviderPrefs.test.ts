import test from 'node:test';
import assert from 'node:assert/strict';
import { setAiModelDefaults, setAiProviderDefaults } from './aiProviderDefaults.ts';
import { readSoundProviderPrefs, resolveSoundProviders, saveSoundProviderPref, soundProviderScope } from './soundProviderPrefs.ts';

const withStorage = (values: Record<string, string>, run: (storage: Map<string, string>) => void) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storage = new Map(Object.entries(values));
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } },
  });
  try { run(storage); }
  finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
};

test('sound choices inherit defaults without writing a project override', () => {
  withStorage({}, (storage) => {
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'minimax', music: 'sonauto-v3' });
    const sizeBeforeRead = storage.size;
    assert.deepEqual(resolveSoundProviders('project-a'), { voice: 'minimax', music: 'sonauto-v3', voiceModelId: 'eleven_multilingual_v2' });
    assert.deepEqual(readSoundProviderPrefs('project-a'), {});
    assert.equal(storage.size, sizeBeforeRead);
  });
});

test('manual sound choices are saved per project and take priority over new defaults', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'minimax', music: 'sonauto-v3' });
    saveSoundProviderPref('project-a', { voice: 'elevenlabs' });
    assert.deepEqual(resolveSoundProviders('project-a'), { voice: 'elevenlabs', music: 'sonauto-v3', voiceModelId: 'eleven_multilingual_v2' });
    assert.deepEqual(resolveSoundProviders('project-b'), { voice: 'minimax', music: 'sonauto-v3', voiceModelId: 'eleven_multilingual_v2' });

    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'minimax', music: 'lyria2' });
    assert.deepEqual(resolveSoundProviders('project-a'), { voice: 'elevenlabs', music: 'lyria2', voiceModelId: 'eleven_multilingual_v2' });
    assert.deepEqual(resolveSoundProviders('project-b'), { voice: 'minimax', music: 'lyria2', voiceModelId: 'eleven_multilingual_v2' });

    saveSoundProviderPref('project-a', { music: 'sonauto-v3', voiceModelId: 'eleven_turbo_v2' });
    assert.deepEqual(readSoundProviderPrefs('project-a'), { voice: 'elevenlabs', music: 'sonauto-v3', voiceModelId: 'eleven_turbo_v2' });
    assert.deepEqual(resolveSoundProviders('project-a'), { voice: 'elevenlabs', music: 'sonauto-v3', voiceModelId: 'eleven_turbo_v2' });
  });
});

test('Eleven Music can be the default and the choice of one project', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'elevenlabs', music: 'eleven-music' });
    assert.equal(resolveSoundProviders('project-a').music, 'eleven-music');
    saveSoundProviderPref('project-a', { music: 'lyria2' });
    saveSoundProviderPref('project-b', { music: 'eleven-music' });
    assert.equal(resolveSoundProviders('project-a').music, 'lyria2');
    assert.deepEqual(readSoundProviderPrefs('project-b'), { music: 'eleven-music' });
  });
});

test('invalid saved choices are ignored and project path wins over name', () => {
  withStorage({ sound_provider_prefs_v1: JSON.stringify({ project: { voice: 'unknown', music: 'unknown' } }) }, () => {
    assert.deepEqual(readSoundProviderPrefs('project'), {});
    assert.equal(soundProviderScope('C:/Projects/Film', 'Other film'), 'c:/projects/film');
    assert.equal(soundProviderScope(null, 'Other film'), 'other film');
    assert.equal(soundProviderScope(), 'default');
  });
});

test('project voice model overrides a changed global voice model', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: '', video: '', voice: 'eleven_turbo_v2' });
    saveSoundProviderPref('project-a', { voiceModelId: 'eleven_flash_v2_5' });
    assert.equal(resolveSoundProviders('project-a').voiceModelId, 'eleven_flash_v2_5');
    assert.equal(resolveSoundProviders('project-b').voiceModelId, 'eleven_turbo_v2');
    setAiModelDefaults({ image: '', video: '', voice: 'eleven_multilingual_v2' });
    assert.equal(resolveSoundProviders('project-a').voiceModelId, 'eleven_flash_v2_5');
    assert.equal(resolveSoundProviders('project-b').voiceModelId, 'eleven_multilingual_v2');
  });
});
