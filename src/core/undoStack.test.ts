import test from 'node:test';
import assert from 'node:assert/strict';
import { createUndoStack } from './undoStack.ts';

test('undo and redo step cleanly and clear future on new edit', () => {
  const stack = createUndoStack(0, { maxSize: 10 });
  stack.push(1, { label: 'First' });
  stack.push(2, { label: 'Second' });
  assert.equal(stack.current(), 2);
  assert.equal(stack.canUndo(), true);
  assert.equal(stack.canRedo(), false);

  assert.equal(stack.undo(), 1);
  assert.equal(stack.undo(), 0);
  assert.equal(stack.undo(), null);
  assert.equal(stack.redo(), 1);

  stack.push(99, { label: 'Branch' });
  assert.equal(stack.canRedo(), false);
  assert.equal(stack.current(), 99);
  assert.deepEqual(stack.historyLabels(), ['Edit', 'First']);
});

test('coalesces rapid edits with the same key inside window', () => {
  let t = 1000;
  const stack = createUndoStack({ x: 0 }, { coalesceMs: 300, now: () => t, clone: (v) => ({ ...v }) });
  stack.push({ x: 1 }, { label: 'Drag', coalesceKey: 'pos' });
  t = 1150;
  stack.push({ x: 2 }, { label: 'Drag', coalesceKey: 'pos' });
  assert.equal(stack.size(), 2);
  assert.deepEqual(stack.current(), { x: 2 });

  t = 2000; // Outside coalesce window.
  stack.push({ x: 3 }, { label: 'Drag', coalesceKey: 'pos' });
  assert.equal(stack.size(), 3);
  assert.deepEqual(stack.undo(), { x: 2 });
  assert.deepEqual(stack.undo(), { x: 0 });
});

test('caps history size strictly to maxSize', () => {
  const stack = createUndoStack(0, { maxSize: 4 });
  for (let i = 1; i <= 10; i += 1) stack.push(i);
  assert.equal(stack.size(), 4);
  assert.equal(stack.undo(), 9);
  assert.equal(stack.undo(), 8);
  assert.equal(stack.undo(), 7);
  assert.equal(stack.undo(), null);
});
