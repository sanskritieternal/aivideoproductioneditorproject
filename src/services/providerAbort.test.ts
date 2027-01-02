// Audit WP-39 (F-0430): a run's Stop reaches its own requests and nobody else's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { providerFetch } from './providerAbort.ts';

test('stopping a run aborts its own request and leaves another one alone', async () => {
  const original = globalThis.fetch;
  const open: Array<() => void> = [];
  globalThis.fetch = ((_input: unknown, init?: RequestInit) => new Promise<Response>((resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })));
    open.push(() => resolve(new Response('ok')));
  })) as typeof fetch;
  try {
    const run = new AbortController();
    const mine = providerFetch('https://example.invalid/mine', { signal: run.signal });
    const theirs = providerFetch('https://example.invalid/theirs');
    run.abort();
    await assert.rejects(mine, /aborted/);
    open[1]();
    assert.equal(await (await theirs).text(), 'ok');
  } finally { globalThis.fetch = original; }
});

test('every provider call that knows its run hands the run\'s signal on', () => {
  for (const [file, runner] of [['replicateService.ts', 'runReplicate'], ['falAiService.ts', 'runFalQueue'], ['falAiService.ts', 'runFal']]) {
    const blocks = readFileSync(new URL(file, import.meta.url), 'utf8').split(/^(?=export |const |async function )/m);
    for (const block of blocks) {
      const name = /^export const (\w+)/.exec(block)?.[1];
      if (!name || !/\busage\b/.test(block) || !new RegExp(`await ${runner}\\(`).test(block)) continue;
      assert.ok(block.includes('usage?.signal'), `${name} does not pass the signal`);
    }
  }
});

test('isProviderCancel tells a cancel from a provider failure, so a fallback does not send the request again after Stop', async () => {
  const { isProviderCancel } = await import('./providerAbort.ts');
  assert.equal(isProviderCancel(new DOMException('The operation was aborted.', 'AbortError')), true);
  assert.equal(isProviderCancel(new Error('Cancelled.')), true);
  const stopped = new Error('Stopped.'); stopped.name = 'ShotStoppedError';
  assert.equal(isProviderCancel(stopped), true);
  assert.equal(isProviderCancel(new Error('Replicate API Error (500): boom')), false);
  assert.equal(isProviderCancel(new Error('Replicate Polling Error: Unauthorized')), false);
  assert.equal(isProviderCancel(null), false);
});

test('providerFetch times out a hanging request cleanly', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = ((_input: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason || Object.assign(new Error('Aborted'), { name: 'AbortError' })));
  })) as typeof fetch;
  try {
    await assert.rejects(
      providerFetch('https://example.invalid/slow', undefined, 25),
      /timed out/i,
    );
  } finally {
    globalThis.fetch = original;
  }
});
