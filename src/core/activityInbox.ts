/**
 * Unified Activity / Notification / Error Inbox (PKG-20).
 *
 * Aggregates studio notifications, generation completions, and QC updates
 * from `StudioEventBus` into a bounded, queryable inbox suitable for both
 * the Activity UI badge and read-only MCP diagnostics tools.
 */

import { studioEventBus, type StudioEventBus } from './eventBus.ts';

export type InboxLevel = 'info' | 'success' | 'warning' | 'error';

export type InboxItem = {
  id: string;
  level: InboxLevel;
  source: 'notification' | 'generation' | 'qc';
  message: string;
  at: number;
  read: boolean;
};

export type InboxSummary = {
  total: number;
  unread: number;
  errors: number;
  warnings: number;
  latest: InboxItem | null;
};

export type ActivityInboxOptions = {
  maxItems?: number;
  now?: () => number;
};

export type ActivityInbox = {
  list(filter?: { level?: InboxLevel; unreadOnly?: boolean }): InboxItem[];
  push(input: { level: InboxLevel; source: InboxItem['source']; message: string }): InboxItem;
  markRead(id: string): boolean;
  markAllRead(): void;
  clear(): void;
  summary(): InboxSummary;
  subscribe(listener: (items: InboxItem[]) => void): () => void;
  dispose(): void;
};

export function createActivityInbox(bus: StudioEventBus = studioEventBus, options: ActivityInboxOptions = {}): ActivityInbox {
  const maxItems = Math.max(10, options.maxItems ?? 200);
  const now = options.now ?? (() => Date.now());
  let seq = 0;
  let items: InboxItem[] = [];
  const listeners = new Set<(items: InboxItem[]) => void>();

  const notify = () => {
    const snap = items.map((item) => ({ ...item }));
    for (const listener of [...listeners]) {
      try {
        listener(snap);
      } catch {
        // Isolate subscriber errors.
      }
    }
  };

  const push: ActivityInbox['push'] = (input) => {
    seq += 1;
    const item: InboxItem = {
      id: `inbox_${seq}`,
      level: input.level,
      source: input.source,
      message: input.message,
      at: now(),
      read: false,
    };
    items = [item, ...items].slice(0, maxItems);
    notify();
    return { ...item };
  };

  const unsubs = [
    bus.on('notification:push', ({ level, message }) => {
      push({ level, source: 'notification', message });
    }),
    bus.on('generation:completed', ({ kind, provider, model }) => {
      const label = model ? `${provider} (${model})` : provider;
      push({ level: 'success', source: 'generation', message: `Generated ${kind} via ${label}` });
    }),
    bus.on('qc:updated', ({ ready, blockerCount, warningCount }) => {
      if (ready && warningCount === 0) return;
      push({
        level: blockerCount > 0 ? 'error' : 'warning',
        source: 'qc',
        message: blockerCount > 0
          ? `QC blocked: ${blockerCount} blocker${blockerCount === 1 ? '' : 's'}, ${warningCount} warning${warningCount === 1 ? '' : 's'}`
          : `QC passed with ${warningCount} warning${warningCount === 1 ? '' : 's'}`,
      });
    }),
  ];

  return {
    list(filter) {
      return items
        .filter((item) => (!filter?.level || item.level === filter.level) && (!filter?.unreadOnly || !item.read))
        .map((item) => ({ ...item }));
    },
    push,
    markRead(id) {
      const found = items.find((item) => item.id === id);
      if (!found || found.read) return false;
      found.read = true;
      notify();
      return true;
    },
    markAllRead() {
      let changed = false;
      for (const item of items) {
        if (!item.read) { item.read = true; changed = true; }
      }
      if (changed) notify();
    },
    clear() {
      if (items.length === 0) return;
      items = [];
      notify();
    },
    summary() {
      let unread = 0;
      let errors = 0;
      let warnings = 0;
      for (const item of items) {
        if (!item.read) unread += 1;
        if (item.level === 'error') errors += 1;
        else if (item.level === 'warning') warnings += 1;
      }
      return { total: items.length, unread, errors, warnings, latest: items[0] ? { ...items[0] } : null };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose() {
      for (const off of unsubs) off();
      listeners.clear();
    },
  };
}

/** Shared singleton inbox for the running Studio window. */
export const activityInbox = createActivityInbox();
