import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The page cannot be mounted in a test: this holds the wiring that was checked live (APP-1314).
test('leaving Node Space inside the save delay still hands the graph over, but never another project its graph', () => {
  const page = readFileSync(new URL('./NodeWorkspace.tsx', import.meta.url), 'utf8');
  assert.match(page, /unsavedGraphRef\.current = \{ from: latestGraphRef\.current, emit \}/);
  assert.match(page, /pending\.from === latestGraphRef\.current && stillOpenRef\.current\?\.\(\) !== false\) pending\.emit\(\)/);
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(app, /sameProjectStillOpen=\{\(\) => projectPathRef\.current === projectPath\}/);
});
