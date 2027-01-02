import test from 'node:test';
import assert from 'node:assert/strict';
import { createPersistentJobQueue, type KeyValueStorage } from './jobQueueStorage.ts';

const memoryStorage = (): KeyValueStorage => {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
};

test('persistent job queue survives restart and flags interrupted running jobs', () => {
  const storage = memoryStorage();
  const q1 = createPersistentJobQueue({ storage, now: () => 100 });
  q1.enqueue({ id: 'j1', idempotencyKey: 'k1', provider: 'fal', kind: 'video' });
  q1.enqueue({ id: 'j2', idempotencyKey: 'k2', provider: 'fal', kind: 'image' });
  q1.claimNext();

  // Simulate app restart reading the same storage.
  const q2 = createPersistentJobQueue({ storage, now: () => 500 });
  assert.equal(q2.restoredCount, 2);
  assert.equal(q2.interruptedCount, 1);
  assert.equal(q2.getInterruptedJobs().length, 1);
  assert.equal(q2.getInterruptedJobs()[0].id, 'j1');

  // Retrying moves it back to queued and persists the update.
  q2.retry('j1');
  const q3 = createPersistentJobQueue({ storage, now: () => 900 });
  assert.equal(q3.interruptedCount, 0);
  assert.equal(q3.get('j1')?.status, 'queued');
});
