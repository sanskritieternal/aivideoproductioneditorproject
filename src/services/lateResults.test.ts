import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLateResults, type ProjectChange } from './lateResults.ts';

const setup = () => {
  const saved: Array<[string, ProjectChange[]]> = [];
  const lost: Array<string | null> = [];
  const open: unknown[] = [];
  const late = createLateResults({ writeSaved: async (folder, changes) => { saved.push([folder, changes]); }, onSaved: () => undefined, onLost: (folder) => { lost.push(folder); } });
  return { late, saved, lost, open, live: (value: unknown) => { open.push(value); } };
};

test('a result for a project that is no longer open goes to its own folder, never to the open one (audit F-0011)', async () => {
  const { late, saved, open, live } = setup();
  const a = late.moveTo('C:/films/a');
  const set = late.bind(a, 'shotPrompts', live);
  set('while open');
  late.moveTo('C:/films/b');
  set('one');
  set('two');
  await late.flush();
  assert.deepEqual(open, ['while open']);
  assert.deepEqual(saved, [['C:/films/a', [{ field: 'shotPrompts', value: 'one' }, { field: 'shotPrompts', value: 'two' }]]]);
});

test('results wait while the project is being left, and a cancelled switch keeps them in the open project', () => {
  const { late, open, live } = setup();
  const set = late.bind(late.moveTo('C:/films/a'), 'references', live);
  late.hold();
  set('x');
  assert.deepEqual(open, []);
  late.release();
  assert.deepEqual(open, ['x']);
});

test('reopened, the project takes the result itself; first save keeps the same project; a never-saved one is reported', async () => {
  const { late, saved, lost, open, live } = setup();
  const first = late.moveTo(null);
  const set = late.bind(first, 'storyBible', live);
  late.named('C:/films/a');
  late.moveTo('C:/films/b');
  late.moveTo('c:\\films\\a\\');
  set('back');
  assert.deepEqual(open, ['back']);
  const unsaved = late.bind(late.moveTo(null), 'storyBible', live);
  late.moveTo('C:/films/b');
  unsaved('gone');
  await late.flush();
  assert.deepEqual(lost, [null]);
  assert.equal(saved.length, 0);
});

// The hook and the screen cannot be run here: this holds the wiring in place.
test('switching holds results, stops the batches and draws a new project page for the new project (F-0011)', () => {
  // Loading, creating and closing a project live in the hook the app calls.
  const app = ['../App.tsx', '../hooks/useProjectFile.ts'].map((path) => readFileSync(new URL(path, import.meta.url), 'utf8')).join('\n');
  assert.match(app, /key=\{projectOwner\.id\}/);
  assert.match(app, /setShotPrompts=\{ownedSetters\.setShotPrompts\}/);
  assert.equal(app.match(/late\.hold\(\);/g)?.length, 3);
  assert.match(app, /holdOpenRuns\(\);\s*setProjectOwner\(late\.moveTo\(folderPath\)\);/);
});
