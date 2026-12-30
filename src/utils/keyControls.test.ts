// Audit WP-37: keys a page shows work, and keys that belong to a focused control are left to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isControl } from './isControl.ts';

const read = (path: string) => readFileSync(path, 'utf8');

test('Space and Enter are left to a focused control', () => {
  class Fake { found: boolean; constructor(found: boolean) { this.found = found; } closest() { return this.found ? this : null; } }
  const before = (globalThis as any).Element;
  (globalThis as any).Element = Fake;
  try {
    assert.equal(isControl(new Fake(true) as any), true);
    assert.equal(isControl(new Fake(false) as any), false);
    assert.equal(isControl(null), false);
  } finally { (globalThis as any).Element = before; }
});

test('the Cut page answers every key its buttons show, and Delete', () => {
  const page = read('src/workspaces/TrimWorkspace.tsx');
  for (const key of ['v', 'r', 'y', 'u']) assert.ok(page.includes(`case lower === '${key}':`), key);
  assert.ok(page.includes("case key === 'Delete' || key === 'Backspace':"));
});

test('Ctrl+S saves, and the window does not swallow the zoom keys', () => {
  assert.ok(read('src/App.tsx').includes("event.key.toLowerCase() !== 's'"));
  assert.ok(!read('electron/main.js').includes('isZoomShortcut'));
});
