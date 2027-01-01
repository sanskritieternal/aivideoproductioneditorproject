/**
 * Global Undo/Redo Stack Contract (PKG-20).
 *
 * Reusable, bounded history manager for workspaces that previously lacked
 * undo/redo (Moodboard, Design, Previs, Auteur Library, SceneWall).
 * Supports optional coalescing so rapid slider/typing updates collapse into
 * a single undo step.
 */

export type UndoStackOptions<T> = {
  maxSize?: number;
  coalesceMs?: number;
  now?: () => number;
  clone?: (value: T) => T;
};

export type PushOptions = {
  label?: string;
  coalesceKey?: string;
};

type UndoEntry<T> = {
  value: T;
  label?: string;
  coalesceKey?: string;
  at: number;
};

export type UndoStack<T> = {
  current(): T;
  push(next: T, options?: PushOptions): void;
  undo(): T | null;
  redo(): T | null;
  canUndo(): boolean;
  canRedo(): boolean;
  historyLabels(): string[];
  clear(initial?: T): void;
  size(): number;
};

export function createUndoStack<T>(initial: T, options: UndoStackOptions<T> = {}): UndoStack<T> {
  const maxSize = Math.max(2, options.maxSize ?? 50);
  const coalesceMs = Math.max(0, options.coalesceMs ?? 500);
  const now = options.now ?? (() => Date.now());
  const clone = options.clone ?? ((v: T) => v);

  let past: UndoEntry<T>[] = [];
  let present: UndoEntry<T> = { value: clone(initial), at: now() };
  let future: UndoEntry<T>[] = [];

  return {
    current() {
      return clone(present.value);
    },

    push(next, pushOpts = {}) {
      const ts = now();
      const canCoalesce =
        Boolean(pushOpts.coalesceKey) &&
        present.coalesceKey === pushOpts.coalesceKey &&
        ts - present.at <= coalesceMs;

      if (canCoalesce) {
        present = { value: clone(next), label: pushOpts.label ?? present.label, coalesceKey: pushOpts.coalesceKey, at: ts };
        future = [];
        return;
      }

      past.push(present);
      if (past.length > maxSize - 1) past = past.slice(past.length - (maxSize - 1));
      present = { value: clone(next), label: pushOpts.label, coalesceKey: pushOpts.coalesceKey, at: ts };
      future = [];
    },

    undo() {
      const prev = past.pop();
      if (!prev) return null;
      future.push(present);
      present = prev;
      return clone(present.value);
    },

    redo() {
      const next = future.pop();
      if (!next) return null;
      past.push(present);
      present = next;
      return clone(present.value);
    },

    canUndo() {
      return past.length > 0;
    },

    canRedo() {
      return future.length > 0;
    },

    historyLabels() {
      return past.map((e) => e.label ?? 'Edit');
    },

    clear(nextInitial) {
      past = [];
      future = [];
      present = { value: clone(nextInitial !== undefined ? nextInitial : present.value), at: now() };
    },

    size() {
      return past.length + 1 + future.length;
    },
  };
}
