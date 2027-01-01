import test from 'node:test';
import assert from 'node:assert/strict';
import { createBatchRun, isTransientFailure, suggestNextStep } from './batchRun.ts';
import {
  geminiNoticeTone, geminiQuotaActive, isGeminiLimitError, localRankReferences, markGeminiQuotaHit, resetGeminiQuota, createGeminiStepAnnouncer,
} from './filmingRefine.ts';
import { customVideoRequestTimeoutMs } from './customVideoEndpoint.ts';
import { validateCustomVideoAdapterConfig } from './customVideoAdapter.ts';

const noWait = { sleep: async () => undefined };

test('a timed-out item is tried again up to 5 times and then counts as one failure', async () => {
  let calls = 0;
  const retries: number[] = [];
  const run = createBatchRun({
    queue: ['90', '91'], retries: 5, pauseAfterFailures: 1, ...noWait,
    runItem: async (id) => { if (id === '91') return true; calls += 1; return { ok: false, error: 'Failed to film Shot 90: Request timed out after 120 s' }; },
    onRetry: (_id, attempt) => retries.push(attempt),
  });
  void run.start(); // a paused batch does not finish until it is stopped, so do not await it
  for (let i = 0; i < 50 && run.snapshot().status !== 'paused'; i += 1) await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(calls, 6, 'first try plus 5 retries');
  assert.deepEqual(retries, [1, 2, 3, 4, 5]);
  assert.equal(run.snapshot().failed.length, 1);
  // The batch paused right after that failure, so shot 91 was not started.
  assert.equal(run.snapshot().status, 'paused');
  assert.equal(run.snapshot().pending.length, 1);
  assert.match(run.snapshot().pauseReason || '', /failed in a row/);
  run.stop();
});

test('an item that works on a later try is a success', async () => {
  let calls = 0;
  const run = createBatchRun({
    queue: ['1'], retries: 5, ...noWait,
    runItem: async () => { calls += 1; return calls < 3 ? { ok: false, error: 'Request timed out after 300 s' } : true; },
  });
  const end = await run.start();
  assert.equal(calls, 3);
  assert.deepEqual(end.completed, ['1']);
  assert.equal(end.failed.length, 0);
});

test('failures that cannot pass by themselves are not retried', async () => {
  let calls = 0;
  const run = createBatchRun({
    queue: ['1'], retries: 5, ...noWait,
    runItem: async () => { calls += 1; return { ok: false, error: 'No storyboard frame yet' }; },
  });
  await run.start();
  assert.equal(calls, 1);
  assert.equal(isTransientFailure('Custom video server returned HTTP 503: busy'), true);
  assert.equal(isTransientFailure('HTTP 403 PERMISSION_DENIED'), false);
  assert.equal(isTransientFailure(''), false);
});

test('without retries an item runs once', async () => {
  let calls = 0;
  const run = createBatchRun({ queue: ['1'], ...noWait, runItem: async () => { calls += 1; return { ok: false, error: 'Request timed out after 120 s' }; } });
  await run.start();
  assert.equal(calls, 1);
});

test('the next-step line fits the reason', () => {
  assert.match(suggestNextStep('Failed to film Shot 90: Request timed out after 120 s'), /Request timeout/);
  assert.match(suggestNextStep('connect ECONNREFUSED 127.0.0.1:8000'), /could not be reached/);
  assert.match(suggestNextStep('HTTP 429 quota'), /limiting requests/);
  assert.match(suggestNextStep('something odd'), /failed list/);
  assert.match(suggestNextStep('something odd', 'image'), /image model/);
  assert.doesNotMatch(suggestNextStep('something odd', 'image'), /video model/);
  assert.match(suggestNextStep('HTTP 429 quota', 'image'), /image model/);
  assert.match(suggestNextStep('connect ECONNREFUSED 127.0.0.1:8000', 'image'), /image server/);
});

test('a Gemini limit is recognised, announced as info, and pauses Gemini for the next shots', () => {
  const error = new Error('The Gemini ranking stopped: {"error":{"code":429,"message":"You exceeded your current quota"}}');
  assert.equal(isGeminiLimitError(error), true);
  assert.equal(geminiNoticeTone(error), 'info');
  assert.equal(geminiNoticeTone(new Error('400 Service agents are being provisioned')), 'warning');
  const announce = createGeminiStepAnnouncer(() => 0);
  const text = announce('context', error)!;
  assert.match(text, /over its limit/);
  assert.match(text, /Filming carries on/);
  assert.doesNotMatch(text, /429/);
  resetGeminiQuota();
  assert.equal(geminiQuotaActive(1000), false);
  markGeminiQuotaHit(1000);
  assert.equal(geminiQuotaActive(1000 + 59 * 60 * 1000), true);
  assert.equal(geminiQuotaActive(1000 + 61 * 60 * 1000), false);
  resetGeminiQuota();
});

test('the local ranking picks references named in the shot, most mentioned first', () => {
  const refs = [
    { name: 'Krishna', imageUrl: 'a.png' },
    { name: 'Radha', imageUrl: 'b.png' },
    { name: 'Yamuna', imageUrl: undefined },
    { name: 'Peacock', imageUrl: 'd.png' },
  ];
  const picked = localRankReferences(refs, { description: 'Krishna plays flute; Krishna smiles', characters: ['Krishna', 'Peacock'], environment: 'Yamuna bank' });
  assert.deepEqual(picked.map((ref) => ref.name), ['Krishna', 'Peacock']);
  assert.deepEqual(localRankReferences(refs, {}), []);
});

test('the video request timeout is the saved setting, or 300 s', () => {
  assert.equal(customVideoRequestTimeoutMs({}), 300000);
  assert.equal(customVideoRequestTimeoutMs({ requestTimeoutSec: 600 }), 600000);
  assert.equal(customVideoRequestTimeoutMs({ requestTimeoutSec: 5 }), 300000);
  assert.throws(() => validateCustomVideoAdapterConfig({ baseUrl: '', submitPath: '', requestBody: '{}', requestTimeoutSec: 10 }), /between 30 and 3600/);
  assert.doesNotThrow(() => validateCustomVideoAdapterConfig({ baseUrl: '', submitPath: '', requestBody: '{}', requestTimeoutSec: 600 }));
});
