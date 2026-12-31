import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { applyFolderChoice, decideClose, hasAddedWork, withRecentProject, type CloseAnswer, type FolderChoice } from './projectSafety.ts';

const { createRecentProjectsStore, sanitize } = createRequire(import.meta.url)('../../electron/recent-projects-store.js');

const choose = async (over: Partial<FolderChoice>) => {
  const done: string[] = [];
  await applyFolderChoice({
    folder: 'F:/new', holdsProject: false, openFolder: null, readOnly: false,
    confirmLoad: async () => false,
    load: async (folder) => { done.push(`load ${folder}`); },
    firstSave: async (folder) => { done.push(`first save ${folder}`); },
    saveOpen: async () => { done.push('save open'); return true; },
    saveAs: async (folder) => { done.push(`save as ${folder}`); },
    ...over,
  });
  return done;
};

test('"Not now" on a folder that holds a project does nothing at all (F-0012)', async () => {
  assert.deepEqual(await choose({ holdsProject: true, openFolder: 'F:/open' }), []);
  assert.deepEqual(await choose({ holdsProject: true, openFolder: 'F:/open', confirmLoad: async () => true }), ['load F:/new']);
});

test('a folder for a never-saved project is its first save; with a project open it is Save As (F-0012, F-0013)', async () => {
  assert.deepEqual(await choose({}), ['first save F:/new']);
  assert.deepEqual(await choose({ openFolder: 'F:/open' }), ['save open', 'save as F:/new']);
  assert.deepEqual(await choose({ openFolder: 'F:/open', saveOpen: async () => null }), [], 'nothing is moved when the old one could not be saved');
  assert.deepEqual(await choose({ openFolder: 'F:/open', readOnly: true }), ['save as F:/new']);
});

const close = async (over: { folder?: string | null; work?: boolean; saves?: boolean[]; answers?: CloseAnswer[]; readOnly?: boolean }) => {
  const saves = [...(over.saves ?? [true])];
  const answers = [...(over.answers ?? [])];
  const asked: string[] = [];
  const result = await decideClose({
    folder: over.folder === undefined ? 'F:/open' : over.folder,
    readOnly: over.readOnly ?? false,
    hasWork: () => over.work ?? false,
    save: async () => saves.shift() ?? false,
    ask: async (reason) => { asked.push(reason); return answers.shift() ?? 'cancel'; },
  });
  return { result, asked };
};

test('closing asks when the save fails or new work was never saved (F-0090)', async () => {
  assert.deepEqual(await close({}), { result: 'close', asked: [] });
  assert.deepEqual(await close({ saves: [false], answers: ['cancel'] }), { result: 'stay', asked: ['save-failed'] });
  assert.deepEqual(await close({ saves: [false], answers: ['close'] }), { result: 'close', asked: ['save-failed'] });
  assert.deepEqual(await close({ saves: [false, false, true], answers: ['save', 'save'] }), { result: 'close', asked: ['save-failed', 'save-failed'] });
  assert.deepEqual(await close({ folder: null }), { result: 'close', asked: [] }, 'an empty, never-saved project closes without a question');
  assert.deepEqual(await close({ folder: null, work: true, answers: ['cancel'] }), { result: 'stay', asked: ['never-saved'] });
  assert.deepEqual(await close({ readOnly: true, saves: [false] }), { result: 'close', asked: [] });
});

test('work is noticed; an untouched project is not work', () => {
  assert.equal(hasAddedWork([[[], []], [null, null], [{ a: 1 }, { a: 1 }], [{}, null]]), false);
  assert.equal(hasAddedWork([[{ script: 'x' }, { script: '' }]]), true);
  assert.equal(hasAddedWork([[[{ id: 1 }], []]]), true);
});

test('the ninth film does not push the first one off the list, here or in the copy on disk (F-0064)', () => {
  let list: Array<{ path: string; name: string }> = [];
  for (let n = 1; n <= 60; n++) list = withRecentProject(list, { path: `F:/film${n}`, name: `Film ${n}` });
  assert.equal(list.length, 60);
  assert.equal(list[0].path, 'F:/film60');
  assert.equal(sanitize(list).length, 60);
  assert.ok(createRecentProjectsStore);
});
