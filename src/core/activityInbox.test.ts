import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioEventBus } from './eventBus.ts';
import { createActivityInbox } from './activityInbox.ts';

test('activity inbox collects bus events, filters, and tracks unread summary', () => {
  const bus = createStudioEventBus();
  const inbox = createActivityInbox(bus, { maxItems: 10, now: () => 100 });

  bus.emit('notification:push', { level: 'info', message: 'Saved project' });
  bus.emit('generation:completed', { kind: 'video', id: 'v1', provider: 'fal', model: 'kling' });
  bus.emit('qc:updated', { ready: false, blockerCount: 1, warningCount: 2 });
  // Clean QC update should not spam the inbox.
  bus.emit('qc:updated', { ready: true, blockerCount: 0, warningCount: 0 });

  const sum = inbox.summary();
  assert.equal(sum.total, 3);
  assert.equal(sum.unread, 3);
  assert.equal(sum.errors, 1);
  assert.equal(sum.warnings, 0);
  assert.equal(inbox.list({ level: 'success' }).length, 1);

  const first = inbox.list()[0];
  assert.equal(inbox.markRead(first.id), true);
  assert.equal(inbox.summary().unread, 2);

  inbox.markAllRead();
  assert.equal(inbox.summary().unread, 0);

  inbox.clear();
  assert.equal(inbox.summary().total, 0);
  inbox.dispose();
});
