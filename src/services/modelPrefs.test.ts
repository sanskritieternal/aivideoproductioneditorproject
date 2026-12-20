import assert from 'node:assert/strict';
import test from 'node:test';
import { IMAGE_DEFAULT_MODELS, MODEL_CAPABILITY_RECORDS } from './modelCapabilityRegistry.ts';
import {
  MODEL_PREFS_STORAGE_KEY,
  describeOptionHint,
  groupModelItems,
  isModelEnabled,
  isModelOptionVisible,
  listModels,
  readModelPrefs,
  setModelEnabled,
  subscribeModelPrefs,
} from './modelPrefs.ts';

const memoryStorage = (initial: Record<string, string> = {}) => {
  const data = { ...initial };
  return { data, getItem: (key: string) => data[key] ?? null, setItem: (key: string, value: string) => { data[key] = value; } };
};

test('prefs read back safely from missing, broken or odd storage', () => {
  assert.deepEqual(readModelPrefs(null), { version: 1, disabled: [] });
  assert.deepEqual(readModelPrefs(memoryStorage({ [MODEL_PREFS_STORAGE_KEY]: '{not json' })), { version: 1, disabled: [] });
  assert.deepEqual(readModelPrefs(memoryStorage({ [MODEL_PREFS_STORAGE_KEY]: JSON.stringify({ disabled: ['a', 3, 'a'] }) })), { version: 1, disabled: ['a'] });
});

test('switching a model off and on is saved, notifies listeners and never touches other keys', () => {
  const storage = memoryStorage({ other_key: 'keep' });
  let calls = 0;
  const stop = subscribeModelPrefs(() => { calls += 1; });
  const off = setModelEnabled('fal:image:krea', false, storage);
  assert.deepEqual(off.disabled, ['fal:image:krea']);
  assert.equal(isModelEnabled('fal:image:krea', off), false);
  const on = setModelEnabled('fal:image:krea', true, storage);
  assert.deepEqual(on.disabled, []);
  stop();
  assert.equal(calls, 2);
  assert.equal(storage.data.other_key, 'keep');
});

test('a switched-off model leaves the list unless it is the current selection or the page asks for it', () => {
  const settingsImages = listModels({ entryPoint: 'settings', media: 'image', prefs: { version: 1, disabled: [] } });
  // Settings may list image models that are not on the Make Image defaults list (post-process tools such as
  // Convert to SVG, APP-580): check every default is present, not an exact count, so a new settings-only
  // image entry does not have to inflate this list.
  for (const option of IMAGE_DEFAULT_MODELS) assert.ok(settingsImages.some((item) => item.id === option.id), `${option.id} missing from settings`);
  assert.ok(settingsImages.length >= IMAGE_DEFAULT_MODELS.length);
  const victim = settingsImages.find((item) => item.id === 'imagen');
  assert.ok(victim);
  const prefs = { version: 1 as const, disabled: [victim.record.key] };
  assert.equal(listModels({ entryPoint: 'settings', media: 'image', prefs }).some((item) => item.id === 'imagen'), false);
  assert.equal(listModels({ entryPoint: 'settings', media: 'image', prefs, keepIds: ['imagen'] }).some((item) => item.id === 'imagen'), true);
  const all = listModels({ entryPoint: 'settings', media: 'image', prefs, includeDisabled: true });
  assert.equal(all.find((item) => item.id === 'imagen')?.enabled, false);
  assert.equal(describeOptionHint(all.find((item) => item.id === 'imagen')!), 'switched off');
});

test('filters by provider spelling, task and media', () => {
  const none = { version: 1 as const, disabled: [] };
  const google = listModels({ entryPoint: 'settings', media: 'image', provider: 'Google', prefs: none });
  assert.ok(google.length > 0 && google.every((item) => item.providerId === 'gemini'));
  const video = listModels({ media: 'video', task: 'image-to-video', prefs: none });
  assert.ok(video.every((item) => item.record.media === 'video' && item.record.tasks.includes('image-to-video')));
  assert.equal(listModels({ entryPoint: 'settings', media: ['image', 'video'], prefs: none }).every((item) => ['image', 'video'].includes(item.record.media)), true);
});

test('configured providers turn availability to ready and the hint goes away', () => {
  const none = { version: 1 as const, disabled: [] };
  const before = listModels({ entryPoint: 'settings', media: 'image', provider: 'fal', prefs: none });
  const after = listModels({ entryPoint: 'settings', media: 'image', provider: 'fal', prefs: none, configuredProviders: new Set(['fal']) });
  assert.ok(before.every((item) => describeOptionHint(item) === 'needs key'));
  assert.ok(after.every((item) => item.availability === 'ready' && describeOptionHint(item) === ''));
});

test('groups keep one group per provider with the readable label', () => {
  const groups = groupModelItems(listModels({ media: 'image', prefs: { version: 1, disabled: [] } }));
  const ids = groups.map((group) => group.providerId);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(groups.find((group) => group.providerId === 'gemini')?.providerLabel, 'Google Gemini');
});

test('option visibility keeps unknown options and the current selection', () => {
  const record = MODEL_CAPABILITY_RECORDS.find((item) => item.aliases.settings?.includes('imagen'));
  assert.ok(record);
  const prefs = { version: 1 as const, disabled: [record.key] };
  assert.equal(isModelOptionVisible('imagen', 'settings', undefined, prefs), false);
  assert.equal(isModelOptionVisible('imagen', 'settings', 'imagen', prefs), true);
  assert.equal(isModelOptionVisible('not-in-registry', 'settings', undefined, prefs), true);
  assert.equal(isModelOptionVisible('imagen', 'nodes', undefined, prefs), true);
});

test('a hosted text model that was never run with a key says "not tried yet" once its key is set (audit D-008)', () => {
  const none = { version: 1 as const, disabled: [] };
  const configured = new Set(['openai-api', 'anthropic', 'deepseek']);
  const list = listModels({ entryPoint: 'settings', media: 'text', prefs: none, configuredProviders: configured });
  const hosted = list.filter((item) => item.record.provider === 'deepseek');
  assert.ok(hosted.length > 0);
  assert.ok(hosted.every((item) => describeOptionHint(item) === 'not tried yet'));
  // a model of the editor's own routes is not marked
  assert.equal(describeOptionHint({ enabled: true, availability: 'ready', record: { media: 'image', verification: 'not-verified', provider: 'fal' } }), '');
});
