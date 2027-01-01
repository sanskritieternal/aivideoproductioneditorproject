import assert from 'node:assert/strict';
import test from 'node:test';
import { executeProviderRequest } from './providerGateway.ts';

test('executeProviderRequest returns data, attempts, and usage tag on first success', async () => {
  const result = await executeProviderRequest(
    async () => ({ ok: true }),
    { tag: { provider: 'gemini', model: 'gemini-2.5-flash', operation: 'text' }, maxRetries: 2 },
  );
  assert.deepEqual(result.data, { ok: true });
  assert.equal(result.attempts, 1);
  assert.equal(result.tag.provider, 'gemini');
});

test('executeProviderRequest retries retryable 503 failures and stops on non-retryable 401 auth errors', async () => {
  let calls = 0;
  const delays: number[] = [];
  const res = await executeProviderRequest(
    async () => {
      calls += 1;
      if (calls < 3) throw Object.assign(new Error('HTTP 503 Service Unavailable'), { status: 503 });
      return 'recovered';
    },
    {
      tag: { provider: 'fal', operation: 'image' },
      maxRetries: 2,
      baseDelayMs: 50,
      sleep: async (ms) => { delays.push(ms); },
    },
  );
  assert.equal(res.data, 'recovered');
  assert.equal(res.attempts, 3);
  assert.deepEqual(delays, [50, 100]);

  let authCalls = 0;
  await assert.rejects(
    executeProviderRequest(
      async () => {
        authCalls += 1;
        throw Object.assign(new Error('Invalid API key'), { status: 401 });
      },
      { tag: { provider: 'replicate', operation: 'video' }, maxRetries: 3, sleep: async () => {} },
    ),
    /Invalid API key/,
  );
  assert.equal(authCalls, 1);
});

test('executeProviderRequest propagates parent AbortSignal immediately without retrying', async () => {
  const controller = new AbortController();
  controller.abort(new Error('User cancelled'));
  let calls = 0;
  await assert.rejects(
    executeProviderRequest(
      async (signal) => {
        calls += 1;
        if (signal.aborted) throw signal.reason;
        return 'nope';
      },
      { tag: { provider: 'xai', operation: 'image' }, maxRetries: 3, signal: controller.signal },
    ),
    /User cancelled/,
  );
  assert.equal(calls, 1);
});
