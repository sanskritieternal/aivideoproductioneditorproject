import test from 'node:test';
import assert from 'node:assert/strict';
import { modelReadsPictures, readSavedPictureModels, setSavedPictureModel } from './pictureCapableModels.ts';

test('a model is offered for picture checks only when it is known to read pictures', () => {
  assert.equal(modelReadsPictures('anthropic', 'claude-sonnet-5-5'), true);
  assert.equal(modelReadsPictures('openai-api', 'gpt-5-mini'), true);
  assert.equal(modelReadsPictures('moonshot', 'kimi-k3'), true);
  assert.equal(modelReadsPictures('dashscope', 'qwen3-vl-plus'), true);
  assert.equal(modelReadsPictures('mistral', 'pixtral-large-latest'), true);
  assert.equal(modelReadsPictures('deepseek', 'deepseek-chat'), false);
  assert.equal(modelReadsPictures('deepseek', 'deepseek-reasoner'), false);
  assert.equal(modelReadsPictures('zai', 'glm-4.6'), false);
  assert.equal(modelReadsPictures('zai', 'glm-4.5v'), true);
  assert.equal(modelReadsPictures('unknown-host', 'anything'), false);
  assert.equal(modelReadsPictures('anthropic', ''), false);
});

test('a saved endpoint the person marked as reading pictures is offered whatever the id', () => {
  assert.equal(modelReadsPictures('endpoint-1', 'my-model', { takesPictures: true }), true);
  assert.equal(modelReadsPictures('endpoint-1', 'my-model', { takesPictures: false }), false);
});

test('a picture mark on a saved endpoint model is kept, offered, and can be taken away', () => {
  const data = new Map<string, string>();
  const store = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  assert.equal(modelReadsPictures('ep-my-api', 'm1', undefined, store), false);
  setSavedPictureModel('ep-my-api', 'm1', true, store);
  assert.equal(modelReadsPictures('ep-my-api', 'm1', undefined, store), true);
  assert.equal(modelReadsPictures('ep-my-api', 'm2', undefined, store), false);
  assert.deepEqual(readSavedPictureModels(store), { 'ep-my-api': ['m1'] });
  setSavedPictureModel('ep-my-api', 'm1', false, store);
  assert.deepEqual(readSavedPictureModels(store), {});
  data.set('custom_picture_models_v1', 'not json');
  assert.deepEqual(readSavedPictureModels(store), {});
});
