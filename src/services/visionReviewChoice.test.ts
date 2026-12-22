import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VISION_REVIEW_MODELS,
  isOfferedVisionModel,
  optionValueToSelection,
  parseVisionReviewSelection,
  resolveVisionReview,
  selectionToOptionValue,
} from './visionReviewChoice.ts';

test('nothing set anywhere keeps the review on embeddings, as today', () => {
  assert.deepEqual(resolveVisionReview(undefined, undefined), { mode: 'embeddings' });
  assert.deepEqual(resolveVisionReview('inherit', 'inherit'), { mode: 'embeddings' });
});

test('a project choice wins over the default, and inherit falls back to it', () => {
  const claude = { provider: 'anthropic' as const, model: 'claude-sonnet-5-5' };
  assert.deepEqual(resolveVisionReview(claude, { provider: 'gemini', model: 'gemini-2.5-flash' }), { mode: 'vision', provider: 'anthropic', model: 'claude-sonnet-5-5' });
  assert.deepEqual(resolveVisionReview('inherit', claude), { mode: 'vision', provider: 'anthropic', model: 'claude-sonnet-5-5' });
});

test('a project can opt out to embeddings even when the default is a model', () => {
  assert.deepEqual(resolveVisionReview('embeddings', { provider: 'openai', model: 'gpt-5-nano' }), { mode: 'embeddings' });
});

test('stored values that are unknown or unoffered become inherit, never an error', () => {
  assert.equal(parseVisionReviewSelection('nonsense'), 'inherit');
  assert.equal(parseVisionReviewSelection(null), 'inherit');
  assert.equal(parseVisionReviewSelection({ provider: 'anthropic', model: 'made-up-model' }), 'inherit');
  assert.deepEqual(parseVisionReviewSelection({ provider: 'anthropic', model: 'claude-haiku-5-5' }), { provider: 'anthropic', model: 'claude-haiku-5-5' });
});

test('every offered model is image-capable by listing and only offered models validate', () => {
  for (const option of VISION_REVIEW_MODELS) {
    assert.equal(isOfferedVisionModel(option.provider, option.model), true);
  }
  assert.equal(isOfferedVisionModel('deepseek', 'deepseek-chat'), false, 'text-only providers are not offered');
});

test('the dropdown value round-trips to the same selection', () => {
  const selection = { provider: 'gemini' as const, model: 'gemini-3.8-flash' };
  assert.deepEqual(optionValueToSelection(selectionToOptionValue(selection)), selection);
  assert.deepEqual(optionValueToSelection(selectionToOptionValue({ provider: 'gemini', model: 'gemini-2.5-pro' })), selection, 'a saved choice of a stopped model becomes its replacement');
  assert.equal(optionValueToSelection(selectionToOptionValue('embeddings')), 'embeddings');
  assert.equal(optionValueToSelection('inherit'), 'inherit');
});

test('the label names the model, or the embeddings check when nothing is set', async () => {
  const { describeVisionReviewSelection } = await import('./visionReviewChoice.ts');
  assert.equal(describeVisionReviewSelection('inherit'), 'Gemini embeddings only');
  assert.equal(describeVisionReviewSelection({ provider: 'anthropic', model: 'claude-sonnet-5-5' }), 'Claude Sonnet 5.5');
});

test('Kimi and DeepSeek vision models are offered, and GLM and Qwen are not (no documented base64 image input)', () => {
  assert.equal(isOfferedVisionModel('moonshot', 'kimi-k3.1-pro'), true);
  assert.equal(isOfferedVisionModel('deepseek', 'deepseek-flash'), true);
  assert.equal(isOfferedVisionModel('deepseek', 'deepseek-chat'), false, 'the text model rejects images');
  assert.equal(isOfferedVisionModel('zai', 'glm-4.6v'), false);
  assert.equal(isOfferedVisionModel('dashscope', 'qwen3-vl-plus'), false);
  assert.deepEqual(parseVisionReviewSelection({ provider: 'moonshot', model: 'kimi-k3' }), { provider: 'moonshot', model: 'kimi-k3' });
});
