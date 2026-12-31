// Plan 109: what a background run window changes in the settings stays with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isolateStorage, runIdFromLocation } from './runWorkerGuard.ts';

test('writes stay in memory; reads see them; the sent-job list is shared', () => {
  const data = new Map<string, string>([['a', '1']]);
  const prototype = {
    getItem(key: string) { return data.get(key) ?? null; },
    setItem(key: string, value: string) { data.set(key, value); },
    removeItem(key: string) { data.delete(key); },
    clear() { data.clear(); },
  } as unknown as Storage;
  const shared = Object.create(prototype) as Storage;
  isolateStorage(prototype, shared, ['jobs']);
  shared.setItem('a', '2');
  shared.setItem('jobs', 'x');
  assert.deepEqual([data.get('a'), shared.getItem('a'), data.get('jobs')], ['1', '2', 'x']);
  shared.removeItem('a');
  shared.clear();
  assert.deepEqual([data.get('a'), shared.getItem('a')], ['1', null]);
  assert.equal(runIdFromLocation('?run=run-1'), 'run-1');
  assert.equal(runIdFromLocation(''), null);
});
