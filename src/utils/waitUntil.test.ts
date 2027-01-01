import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { waitUntil } from './waitUntil.ts';

test('waitUntil returns true at once, true when the check turns true, false at the deadline', async () => {
  assert.equal(await waitUntil(() => true, 50), true);
  let calls = 0;
  assert.equal(await waitUntil(() => ++calls >= 3, 500, 5), true);
  assert.ok(calls >= 3);
  assert.equal(await waitUntil(() => false, 40, 5), false);
});

// Creating a project while another is open renamed the open project and left the new folder empty (APP-116): the save after the
// close ran the old render's saveProjectAt, which still held the old project's folder and data. the app's project hook cannot be run here,
// so the guard reads its source: the save of the new project must go through the ref that always holds the newest render.
test('handleCreateNewProject saves the new project through the latest saveProjectAt, after the old project has closed', () => {
  const source = readFileSync(new URL('../hooks/useProjectFile.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const start = source.indexOf('const handleCreateNewProject = async');
  const end = source.indexOf('const pushProjectToCloud', start);
  const body = source.slice(start, end);
  assert.ok(start > 0 && end > start, 'found handleCreateNewProject');
  assert.match(body, /await waitUntil\(\(\) => projectPathRef\.current === null\)/);
  assert.match(body, /await saveProjectAtRef\.current\(folderPath, \{ name: trimmedName, throwOnError: true \}\)/);
  // the one save before closing the open project may use the plain function; no save of the new folder may
  assert.ok(!/await saveProjectAt\(folderPath/.test(body), 'the new project must not be saved with the stale saveProjectAt');
});
