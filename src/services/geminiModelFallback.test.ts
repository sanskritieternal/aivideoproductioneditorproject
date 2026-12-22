import test from 'node:test';
import assert from 'node:assert/strict';

import { isModelNotFoundError, pickFallbackModel, withModelFallback } from './geminiModelFallback.ts';

test('recognises the API "model not found" error', () => {
  assert.equal(isModelNotFoundError(new Error('{"error":{"code":404,"message":"models/gemini-3.1-flash-preview is not found for API version v1beta, or is not supported for generateContent."}}')), true);
  assert.equal(isModelNotFoundError(new Error('429 RESOURCE_EXHAUSTED')), false);
});

test('picks the next listed model of the same family', () => {
  const available = new Set(['gemini-3.6-flash', 'gemini-3.8-flash', 'gemini-2.5-flash-image']);
  assert.equal(pickFallbackModel('gemini-3.8-flash', available), 'gemini-3.6-flash');
  assert.equal(pickFallbackModel('gemini-3.1-pro-preview', available), 'gemini-3.8-flash');
  assert.equal(pickFallbackModel('gemini-3.1-flash-image', available), 'gemini-2.5-flash-image');
});

test('falls back to the chain when the list is unknown, and never to the same model', () => {
  assert.equal(pickFallbackModel('gemini-3.8-flash', null), 'gemini-3.6-flash');
  assert.equal(pickFallbackModel('unknown-model', null), null);
  assert.equal(pickFallbackModel('gemini-3.8-flash', new Set(['gemini-3.8-flash'])), null);
});

test('a model Google has stopped is swapped before the call, so an old project makes one request, not two', async () => {
  const sent: string[] = [];
  const client = withModelFallback({ models: { generateContent: async (p: { model: string }) => { sent.push(p.model); return {}; } } } as never) as unknown as { models: { generateContent: (p: { model: string }) => Promise<unknown> } };
  for (const model of ['gemini-3-pro-image-preview', 'gemini-3.1-flash-image-preview', 'gemini-2.5-flash', 'gemini-3.8-flash']) await client.models.generateContent({ model });
  assert.deepEqual(sent, ['gemini-3-pro-image', 'gemini-3.1-flash-image', 'gemini-3.5-flash-lite', 'gemini-3.8-flash']);
});

test('a 402 from Google names the key that was used (its last four characters) and keeps the original text', async () => {
  const key = 'AQ.secret-key-0123456789-L8w';
  const fake = { apiKey: key, models: { generateContent: async () => { throw new Error('{"error":{"code":402,"message":"Your prepayment credits are depleted."}}'); } } };
  const client = withModelFallback(fake as never) as unknown as { models: { generateContent: (p: { model: string }) => Promise<unknown> } };
  await assert.rejects(() => client.models.generateContent({ model: 'gemini-3-pro-image-preview' }), (error: Error) => {
    assert.match(error.message, /prepayment credits are depleted/);
    assert.match(error.message, /Google Gemini key ending …-L8w was used/);
    assert.equal(error.message.includes(key), false);
    return true;
  });
});

test('an error that is not about the key is passed on unchanged', async () => {
  const fake = { apiKey: 'AQ.abcdefgh-1234', models: { generateContent: async () => { throw new Error('503 overloaded'); } } };
  const client = withModelFallback(fake as never) as unknown as { models: { generateContent: (p: { model: string }) => Promise<unknown> } };
  await assert.rejects(() => client.models.generateContent({ model: 'gemini-3-pro-image-preview' }), (error: Error) => error.message === '503 overloaded');
});
