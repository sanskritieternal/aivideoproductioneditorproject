import test from 'node:test';
import assert from 'node:assert/strict';
import { defineModelCatalog } from './modelCapabilityRegistry.ts';
import {
  getAiProviderDefaults,
  getAiModelDefaults,
  getDefaultHubImageModel,
  getDefaultHubVideoModel,
  getDefaultImageModel,
  getDefaultVideoModel,
  getDefaultVoiceModel,
  isEndpointAppDefault,
  makeEndpointModelAppDefault,
  setAiProviderDefaults,
  setAiModelDefaults,
  subscribeAiProviderDefaults,
} from './aiProviderDefaults.ts';

const withStorage = (values: Record<string, string>, run: () => void) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storage = new Map(Object.entries(values));
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } },
  });
  try { run(); }
  finally {
    if (original) Object.defineProperty(globalThis, 'window', original);
    else delete (globalThis as { window?: unknown }).window;
  }
};

test('provider defaults migrate the earlier Auto choice', () => {
  withStorage({ ai_default_mode_v1: 'auto' }, () => {
    assert.equal(getAiProviderDefaults().image, 'auto');
    assert.equal(getDefaultVideoModel(), 'auto');
  });
});

test('provider choices map to supported models in both workspaces', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'local', image: 'replicate', video: 'fal', voice: 'minimax', music: 'sonauto-v3' });
    assert.deepEqual(getAiProviderDefaults(), { text: 'local', image: 'replicate', video: 'fal', voice: 'minimax', music: 'sonauto-v3' });
    assert.equal(getDefaultImageModel(), 'flux-pro');
    assert.equal(getDefaultHubImageModel(), 'flux-pro');
    assert.equal(getDefaultVideoModel(), 'seedance-25-t2v-fal');
    assert.equal(getDefaultHubVideoModel(), 'seedance-25-t2v-fal');
  });
});

test('a fresh install with only VEO Studio connected defaults to it instead of an unconfigured Gemini', () => {
  const veoStudioReady = JSON.stringify({ protocol: 'veo-studio', baseUrl: 'http://127.0.0.1:38108', authValue: 'test-key' });
  withStorage({ custom_video_adapter_v1: veoStudioReady }, () => {
    assert.equal(getDefaultImageModel(), 'veo-studio-image');
    assert.equal(getDefaultHubImageModel(), 'veo-studio-image');
    assert.equal(getDefaultVideoModel(), 'custom-video');
    assert.equal(getDefaultHubVideoModel(), 'custom-video');
  });
  // Still falls back to Gemini when nothing at all is configured (unchanged behavior).
  withStorage({}, () => {
    assert.equal(getDefaultImageModel(), 'gemini-pro');
    assert.equal(getDefaultVideoModel(), 'gemini-omni');
  });
  // An incomplete VEO Studio config (no API key yet) isn't "ready", so this doesn't kick in.
  withStorage({ custom_video_adapter_v1: JSON.stringify({ protocol: 'veo-studio', baseUrl: 'http://127.0.0.1:38108' }) }, () => {
    assert.equal(getDefaultImageModel(), 'gemini-pro');
  });
  // Never overrides a provider the user actually configured, even alongside VEO Studio.
  withStorage({ custom_video_adapter_v1: veoStudioReady, gemini_api_key: 'real-key' }, () => {
    assert.equal(getDefaultImageModel(), 'gemini-pro');
  });
  // A local text model or a voice key cannot make images or video, so VEO Studio still wins.
  withStorage({ custom_video_adapter_v1: veoStudioReady, local_llm_config_v1: '{"model":"qwen3"}', elevenlabs_api_key: 'voice-key' }, () => {
    assert.equal(getDefaultImageModel(), 'veo-studio-image');
    assert.equal(getDefaultVideoModel(), 'custom-video');
  });
});

test('invalid stored providers fall back to safe defaults', () => {
  withStorage({ ai_provider_defaults_v1: JSON.stringify({ image: 'unknown', video: 'unknown' }) }, () => {
    assert.equal(getAiProviderDefaults().image, 'gemini');
    assert.equal(getDefaultVideoModel(), 'gemini-omni');
  });
});

test('local video default resolves to local models in both video workflows', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'local', image: 'local', video: 'local', voice: 'elevenlabs', music: 'lyria2' });
    assert.equal(getDefaultVideoModel(), 'ltx-23-local');
    assert.equal(getDefaultHubVideoModel(), 'ltx-23-local');
  });
});

test('custom video default resolves to the configurable adapter in both workflows', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'custom', voice: 'elevenlabs', music: 'lyria2' });
    assert.equal(getDefaultVideoModel(), 'custom-video');
    assert.equal(getDefaultHubVideoModel(), 'custom-video');
  });
});

test('specific model defaults override provider presets and map to Hub model IDs', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'replicate', video: 'fal', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: 'z-image', video: 'kling-v3-pro-t2v-fal', voice: 'eleven_turbo_v2' });
    assert.deepEqual(getAiModelDefaults(), { image: 'z-image', video: 'kling-v3-pro-t2v-fal', voice: 'eleven_turbo_v2' });
    assert.equal(getDefaultImageModel(), 'z-image');
    assert.equal(getDefaultHubImageModel(), 'z-image');
    assert.equal(getDefaultVideoModel(), 'kling-v3-pro-t2v-fal');
    assert.equal(getDefaultHubVideoModel(), 'kling-v3-pro-t2v-fal');
    assert.equal(getDefaultVoiceModel(), 'eleven_turbo_v2');
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'elevenlabs', music: 'lyria2' });
    assert.deepEqual(getAiModelDefaults(), { image: '', video: '', voice: 'eleven_turbo_v2' });
  });
});

test('open workspaces are notified when provider or model defaults change', () => {
  withStorage({}, () => {
    const observed: string[] = [];
    const unsubscribe = subscribeAiProviderDefaults(() => observed.push(getDefaultVideoModel()));
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'fal', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: '', video: 'kling-v3-pro-t2v-fal', voice: '' });
    unsubscribe();
    setAiModelDefaults({ image: '', video: '', voice: '' });
    assert.deepEqual(observed, ['seedance-25-t2v-fal', 'kling-v3-pro-t2v-fal']);
  });
});

test('ElevenLabs voice model default is ignored for a different voice provider', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: '', video: '', voice: 'eleven_turbo_v2' });
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'minimax', music: 'lyria2' });
    assert.equal(getAiModelDefaults().voice, '');
    assert.equal(getDefaultVoiceModel(), 'eleven_multilingual_v2');
  });
});

test('oversized voice model defaults fall back to the provider preset', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: '', video: '', voice: 'x'.repeat(101) });
    assert.equal(getAiModelDefaults().voice, '');
    assert.equal(getDefaultVoiceModel(), 'eleven_multilingual_v2');
  });
});

// APP-441: the Defaults page used to offer only the short list of provider presets (1 to 3 models a provider) while the Models
// page listed every model the pages can run. Any model of the chosen provider that a page can run can be the default.
defineModelCatalog(['image-workspace', 'project-hub'], 'image', [{ id: 'test-fal-image-extra', label: 'Test fal image', provider: 'fal' }], () => ({ tasks: ['text-to-image'], inputs: { prompt: true } }));
defineModelCatalog(['video-workspace'], 'video', [{ id: 'test-fal-video-extra', label: 'Test fal video', provider: 'fal' }], () => ({ tasks: ['text-to-video'], inputs: { prompt: true } }));

test('a model of the chosen provider that the Models page lists, but the presets do not, can be the default', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'fal', video: 'fal', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: 'test-fal-image-extra', video: 'test-fal-video-extra', voice: '' });
    assert.deepEqual(getAiModelDefaults(), { image: 'test-fal-image-extra', video: 'test-fal-video-extra', voice: '' });
    assert.equal(getDefaultImageModel(), 'test-fal-image-extra');
    assert.equal(getDefaultVideoModel(), 'test-fal-video-extra');
  });
});

test('the Project hub uses the hub id of such a model, or the provider preset when the hub does not know it', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'fal', video: 'fal', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: 'test-fal-image-extra', video: 'test-fal-video-extra', voice: '' });
    assert.equal(getDefaultHubImageModel(), 'test-fal-image-extra', 'the hub knows this image model');
    assert.equal(getDefaultHubVideoModel(), 'seedance-25-t2v-fal', 'the hub has no id for this video model, so the fal preset is used');
  });
});

test('a model of another provider, or one nothing lists, is not accepted as the default', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'gemini', video: 'gemini', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: 'test-fal-image-extra', video: 'test-fal-video-extra', voice: '' });
    assert.deepEqual(getAiModelDefaults(), { image: '', video: '', voice: '' }, 'a fal model under Gemini is dropped');
    setAiProviderDefaults({ text: 'gemini', image: 'fal', video: 'fal', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: 'no-such-model', video: 'no-such-model', voice: '' });
    assert.deepEqual(getAiModelDefaults(), { image: '', video: '', voice: '' });
  });
});

// APP-442: MachGen runs on Make Image and Make Video, so it can be the default provider like fal.ai and Replicate.
defineModelCatalog(['image-workspace'], 'image', [{ id: 'test-machgen-image', label: 'Test MachGen image', provider: 'machgen' }], () => ({ tasks: ['text-to-image'], inputs: { prompt: true } }));

test('MachGen can be the default image and video provider, with its own presets', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'machgen', video: 'machgen', voice: 'elevenlabs', music: 'lyria2' });
    assert.equal(getAiProviderDefaults().image, 'machgen');
    assert.equal(getAiProviderDefaults().video, 'machgen');
    assert.equal(getDefaultImageModel(), 'machgen-flux2-dev');
    assert.equal(getDefaultVideoModel(), 'machgen-minimax-h3-turbo');
    assert.equal(getDefaultHubImageModel(), 'machgen-flux2-dev');
    assert.equal(getDefaultHubVideoModel(), 'auto', 'the Project hub has no MachGen video model');
  });
});

test('a MachGen model is accepted as the default only under MachGen', () => {
  withStorage({}, () => {
    setAiProviderDefaults({ text: 'gemini', image: 'machgen', video: 'machgen', voice: 'elevenlabs', music: 'lyria2' });
    setAiModelDefaults({ image: 'test-machgen-image', video: '', voice: '' });
    assert.equal(getDefaultImageModel(), 'test-machgen-image');
    setAiProviderDefaults({ text: 'gemini', image: 'fal', video: 'fal', voice: 'elevenlabs', music: 'lyria2' });
    assert.equal(getAiModelDefaults().image, '', 'a MachGen model under fal.ai is dropped');
  });
});

test('an endpoint Default model starts new pictures only once the app default is that endpoint, and one call makes it so (APP-1127)', () => {
  const endpoints = JSON.stringify([{ id: 'ep-veo-studio-image', label: 'veo studio image', baseUrl: 'https://api.veostudio.net/v1', media: 'image', models: [{ id: 'nano-banana-3', label: 'Nano Banana 3' }, { id: 'nano-banana-2.1', label: 'Nano Banana 2.1' }, { id: 'nano-banana-lite', label: 'Nano Banana Lite' }], defaultModelId: 'nano-banana-lite' }]);
  withStorage({ custom_endpoints_v1: endpoints }, () => {
    // The endpoint says "lite", but the app default is still Gemini: the picker would start on another model.
    assert.equal(isEndpointAppDefault('image', 'ep-veo-studio-image'), false);
    assert.equal(getDefaultImageModel(), 'gemini-pro');
    assert.equal(makeEndpointModelAppDefault('image', 'ep-veo-studio-image/nano-banana-lite'), true);
    assert.equal(isEndpointAppDefault('image', 'ep-veo-studio-image'), true);
    assert.equal(getDefaultImageModel(), 'ep-veo-studio-image/nano-banana-lite');
    assert.equal(getDefaultHubImageModel(), 'ep-veo-studio-image/nano-banana-lite');
    // Another endpoint is not the default, and a model nobody saved is refused with nothing changed.
    assert.equal(isEndpointAppDefault('image', 'ep-other'), false);
    assert.equal(makeEndpointModelAppDefault('image', 'ep-veo-studio-image/not-a-model'), false);
    assert.equal(getDefaultImageModel(), 'ep-veo-studio-image/nano-banana-lite');
  });
});
