import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudioEventBus } from './eventBus.ts';

test('eventBus delivers typed events, supports once/unsubscribe, and isolates listener errors', () => {
  const bus = createStudioEventBus();
  const seen: string[] = [];
  const off = bus.on('project:opened', (payload) => { seen.push(payload.name); });
  bus.on('project:opened', () => { throw new Error('boom'); });
  bus.once('project:opened', (payload) => { seen.push(`once:${payload.name}`); });

  bus.emit('project:opened', { path: 'F:/demo', name: 'Demo' });
  bus.emit('project:opened', { path: 'F:/demo', name: 'Demo2' });
  assert.deepEqual(seen, ['Demo', 'once:Demo', 'Demo2']);

  off();
  assert.equal(bus.listenerCount('project:opened'), 1);
  bus.clear();
  assert.equal(bus.listenerCount('project:opened'), 0);
});
