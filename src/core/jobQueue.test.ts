import test from 'node:test';
import assert from 'node:assert/strict';
import { createJobQueue } from './jobQueue.ts';

test('enqueue deduplicates active and completed idempotency keys', () => {
  let t = 100;
  const q = createJobQueue({ now: () => ++t });
  const a = q.enqueue({ id: 'j1', idempotencyKey: 'shot-1:v1', provider: 'fal', kind: 'video' });
  assert.equal(a.duplicate, false);
  const b = q.enqueue({ id: 'j2', idempotencyKey: 'shot-1:v1', provider: 'fal', kind: 'video' });
  assert.equal(b.duplicate, true);
  assert.equal(b.job.id, 'j1');

  q.claimNext();
  q.complete('j1');
  const c = q.enqueue({ id: 'j3', idempotencyKey: 'shot-1:v1', provider: 'fal', kind: 'video' });
  assert.equal(c.duplicate, true);
});

test('per-provider concurrency caps isolate slow providers', () => {
  let t = 0;
  const q = createJobQueue({ defaultConcurrency: 1, providerConcurrency: { fal: 1, replicate: 2 }, now: () => ++t });
  q.enqueue({ id: 'f1', idempotencyKey: 'k1', provider: 'fal', kind: 'image' });
  q.enqueue({ id: 'f2', idempotencyKey: 'k2', provider: 'fal', kind: 'image' });
  q.enqueue({ id: 'r1', idempotencyKey: 'k3', provider: 'replicate', kind: 'image' });

  assert.equal(q.claimNext()?.id, 'f1');
  // f2 is blocked by fal cap (1), so r1 runs next.
  assert.equal(q.claimNext()?.id, 'r1');
  assert.equal(q.claimNext(), null);
  assert.equal(q.runningCount('fal'), 1);
  assert.equal(q.runningCount('replicate'), 1);

  q.complete('f1');
  assert.equal(q.claimNext()?.id, 'f2');
});

test('serialize and hydrate mark in-flight running jobs as interrupted for safe restart recovery', () => {
  let t = 50;
  const q1 = createJobQueue({ now: () => ++t });
  q1.enqueue({ id: 'j1', idempotencyKey: 'k1', provider: 'google', kind: 'image' });
  q1.enqueue({ id: 'j2', idempotencyKey: 'k2', provider: 'google', kind: 'video' });
  q1.claimNext();
  const snapshot = q1.serialize();

  const q2 = createJobQueue({ now: () => 500 });
  const result = q2.hydrate(snapshot);
  assert.deepEqual(result, { restored: 2, interrupted: 1 });
  assert.equal(q2.get('j1')?.status, 'interrupted');
  assert.equal(q2.get('j2')?.status, 'queued');
  assert.equal(q2.runningCount(), 0);

  // Explicit retry moves interrupted job back to queued.
  assert.equal(q2.retry('j1')?.status, 'queued');
});

test('failed and cancelled jobs allow clean retry with the same idempotency key', () => {
  let t = 0;
  const q = createJobQueue({ now: () => ++t });
  q.enqueue({ id: 'j1', idempotencyKey: 'k1', provider: 'fal', kind: 'image' });
  q.claimNext();
  q.fail('j1', 'timeout');
  assert.equal(q.get('j1')?.status, 'failed');

  const re = q.enqueue({ id: 'j2', idempotencyKey: 'k1', provider: 'fal', kind: 'image' });
  assert.equal(re.duplicate, false);
  assert.equal(re.job.id, 'j2');

  q.cancel('j2');
  assert.equal(q.get('j2')?.status, 'cancelled');
});
