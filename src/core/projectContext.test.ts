import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioEventBus } from './eventBus.ts';
import { createProjectContextStore } from './projectContext.ts';

test('project context syncs with event bus and tracks dirty/saved state', () => {
  const bus = createStudioEventBus();
  const store = createProjectContextStore(bus);
  const seen: string[] = [];
  store.subscribe((s) => seen.push(`${s.name}:${s.dirty}:${s.revision}`));

  store.setProject('F:/films/demo', 'Demo Film');
  assert.equal(store.getState().path, 'F:/films/demo');
  assert.equal(store.getState().name, 'Demo Film');
  assert.equal(store.getState().dirty, false);

  bus.emit('shot:updated', { shotId: 's1', sceneNumber: 1 });
  assert.equal(store.getState().dirty, true);

  store.markSaved(12345);
  assert.equal(store.getState().dirty, false);
  assert.equal(store.getState().lastSavedAt, 12345);

  bus.emit('qc:updated', { ready: false, blockerCount: 2, warningCount: 1 });
  assert.deepEqual(store.getState().qc, { ready: false, blockerCount: 2, warningCount: 1 });

  store.clearProject();
  assert.equal(store.getState().path, null);
  assert.equal(store.getState().name, '');
  assert.equal(store.getState().qc, null);
  assert.ok(seen.length >= 4);

  store.dispose();
  bus.emit('project:opened', { path: 'F:/x', name: 'Ignored' });
  assert.equal(store.getState().path, null);
});
