import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IMAGE_DEFAULT_MODELS,
  MODEL_CAPABILITY_RECORDS,
  VIDEO_DEFAULT_MODELS,
  findModelCapability,
  defineModelCatalog,
  getModelAlias,
  getModelCapabilitiesForEntryPoint,
  isModelTaskSupported,
  resolveModelAvailability,
  resolveModelOutputGate,
  describeModelOutputGate,
  describeModelRuntimeAvailability,
  buildModelVerificationInventory,
  summarizeModelVerificationInventory,
} from './modelCapabilityRegistry.ts';

test('every Settings default resolves through the shared capability record', () => {
  for (const option of [...IMAGE_DEFAULT_MODELS, ...VIDEO_DEFAULT_MODELS]) {
    const capability = findModelCapability(option.id, 'settings');
    assert.ok(capability, `missing Settings capability for ${option.id}`);
    assert.equal(getModelAlias(capability, 'project-hub'), option.id);
    assert.equal(capability.status, 'integrated');
  }
});

test('runtime availability distinguishes provider configuration from local setup', () => {
  const cloud = findModelCapability('gemini-pro', 'settings');
  const local = findModelCapability('flux-3-klein-local', 'settings');
  assert.ok(cloud && local);
  assert.equal(resolveModelAvailability(cloud), 'needs-provider-configuration');
  assert.equal(resolveModelAvailability(cloud, new Set(['gemini'])), 'ready');
  assert.equal(resolveModelAvailability(local), 'needs-local-setup');
  assert.equal(resolveModelAvailability(local, new Set(['local'])), 'ready');
  assert.equal(describeModelRuntimeAvailability('ready'), 'Configured / ready');
});

test('output release gate never treats configuration or fixtures as live verification', () => {
  const cloud = findModelCapability('gemini-pro', 'settings');
  const codex = findModelCapability('codex', 'settings');
  assert.ok(cloud && codex);
  assert.equal(resolveModelOutputGate(cloud), 'blocked-provider-configuration');
  assert.equal(resolveModelOutputGate(cloud, new Set(['gemini'])), 'integrated-unverified');
  assert.equal(resolveModelOutputGate(codex), 'live-output-verified');
  assert.equal(resolveModelOutputGate(codex, new Set(['codex'])), 'live-output-verified');
  assert.equal(resolveModelOutputGate(findModelCapability('local', 'settings')!), 'blocked-local-setup');
  assert.equal(describeModelOutputGate('fixture-tested'), 'Fixture tested; live output unverified');
});

test('verification inventory includes every registered route with auditable live evidence', () => {
  const inventory = buildModelVerificationInventory(new Set(['codex']));
  const summary = summarizeModelVerificationInventory(inventory);
  assert.equal(summary.total, MODEL_CAPABILITY_RECORDS.length);
  const codex = inventory.find((item) => item.key === 'codex:text-agent');
  assert.equal(codex?.outputGate, 'live-output-verified');
  assert.ok(codex?.evidence?.source);
  assert.ok(inventory.every((item) => item.entryPoints.length > 0 && item.tasks.length > 0));
});

test('text, voice and music Settings routes are represented', () => {
  assert.equal(findModelCapability('gemini', 'settings')?.media, 'text');
  assert.equal(findModelCapability('eleven_multilingual_v2', 'settings')?.media, 'voice');
  assert.equal(findModelCapability('lyria2', 'settings')?.media, 'music');
  assert.equal(findModelCapability('sonauto-v3', 'settings')?.media, 'music');
  assert.equal(findModelCapability('eleven-music', 'settings')?.provider, 'elevenlabs');
});

test('live catalogs preserve compatibility IDs while adding task metadata', () => {
  const options = defineModelCatalog('nodes', 'image', [
    { id: 'fixture-image-model', label: 'Fixture Image', provider: 'Fixture' },
  ], () => ({
    tasks: ['text-to-image'],
    inputs: { prompt: true },
    verification: 'fixture-verified',
  }));
  assert.equal(options[0].id, 'fixture-image-model');
  const record = findModelCapability('fixture-image-model', 'nodes');
  assert.ok(record);
  assert.equal(record.verification, 'fixture-verified');
  assert.deepEqual(record.tasks, ['text-to-image']);
});

test('registry keys and aliases are unique within each entry point', () => {
  assert.equal(new Set(MODEL_CAPABILITY_RECORDS.map((record) => record.key)).size, MODEL_CAPABILITY_RECORDS.length);
  for (const entryPoint of ['settings', 'image-workspace', 'video-workspace', 'avatar-workspace', 'world-workspace', 'sound-workspace', 'project-hub', 'auto-routing', 'nodes', 'assistant'] as const) {
    const aliases = MODEL_CAPABILITY_RECORDS.flatMap((record) => record.aliases[entryPoint] || []);
    assert.equal(new Set(aliases).size, aliases.length, `duplicate alias in ${entryPoint}`);
  }
});

test('task-level support distinguishes text-to-video from image-only video models', () => {
  assert.equal(isModelTaskSupported('seedance-25-t2v-fal', 'text-to-video', 'settings'), true);
  assert.equal(isModelTaskSupported('seedance-25-t2v-fal', 'image-to-video', 'settings'), false);
  assert.equal(isModelTaskSupported('seedance-25-i2v-fal', 'image-to-video', 'settings'), true);
  assert.equal(isModelTaskSupported('seedance-25-i2v-fal', 'text-to-video', 'settings'), false);
});

test('entry-point queries do not advertise one media family in another workspace', () => {
  const image = getModelCapabilitiesForEntryPoint('image-workspace', 'image');
  const video = getModelCapabilitiesForEntryPoint('video-workspace', 'video');
  assert.equal(image.length, IMAGE_DEFAULT_MODELS.length);
  assert.equal(video.length, VIDEO_DEFAULT_MODELS.length);
  assert.ok(image.every((record) => record.media === 'image'));
  assert.ok(video.every((record) => record.media === 'video'));
});

test('Convert to SVG (plan 69, APP-580) lists both fal models, not yet verified', () => {
  const standard = findModelCapability('fal-ai/recraft/vectorize', 'settings');
  const detailed = findModelCapability('baidu/unlimited-svg', 'settings');
  assert.ok(standard, 'missing the Standard (Recraft Vectorize) record');
  assert.ok(detailed, 'missing the Detailed (Unlimited-SVG) record');
  for (const record of [standard, detailed]) {
    assert.equal(record!.provider, 'fal');
    assert.equal(record!.media, 'image');
    assert.deepEqual(record!.tasks, ['image-edit']);
    assert.equal(record!.status, 'listed-unverified');
    assert.equal(record!.verification, 'not-verified');
    assert.equal(resolveModelOutputGate(record!), 'blocked-provider-configuration');
    assert.equal(resolveModelOutputGate(record!, new Set(['fal'])), 'integrated-unverified');
  }
});
