import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('an imported video gets its true length (audit F-0035)', () => {
  assert.match(read('../App.tsx'), /duration: prepared\.durationSeconds \|\| importedItem\.duration/);
});

test('a file on disk is copied into the project by the main process, not read into the page (audit F-0036)', () => {
  assert.match(read('./projectService.ts'), /if \(sourcePath\) await api\.copyProjectFile!/);
  assert.match(read('../../electron/preload.js'), /project:copyProjectFile/);
  const handler = read('../../electron/main.js').split("ipcMain.handle('project:copyProjectFile'")[1].slice(0, 500);
  assert.match(handler, /resolveProjectPath/);
  assert.equal(handler.match(/assertNotSensitivePath/g)?.length, 2);
});
