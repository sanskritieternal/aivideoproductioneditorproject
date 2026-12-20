// The folder of one film (GEN-064): its name, the files of the approved steps, and writing them with the desktop's folder call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { filesToWrite, filmFolderName, filmFolderPath, stepOfPackageFile, writeFilmFiles } from './filmFolder.ts';
import { packageFiles } from './package.ts';
import { scriptedRun } from './testRun.ts';
import type { Run } from './types.ts';

const run = (patch: Partial<Run> = {}): Run => ({ ...scriptedRun(), id: 'run-abc123xy', name: 'Why kites fly on Makar Sankranti', ...patch });

test('a film folder is named from the title and a short id, and the path uses the separator of the master folder', () => {
  assert.equal(filmFolderName(run()), 'why-kites-fly-on-makar-sankranti-23xy');
  assert.equal(filmFolderName(run({ name: '' , topic: '' })), 'film-23xy');
  assert.equal(filmFolderPath('F:' + String.fromCharCode(92) + 'Films' + String.fromCharCode(92), run()), 'F:' + String.fromCharCode(92) + 'Films' + String.fromCharCode(92) + 'why-kites-fly-on-makar-sankranti-23xy');
  assert.equal(filmFolderPath('/home/me/films', run()), '/home/me/films/why-kites-fly-on-makar-sankranti-23xy');
  assert.ok(filmFolderName(run({ name: 'A'.repeat(200) })).length <= 53, 'a long title is cut');
});

test('each package file belongs to a step, and only the files of approved steps are written', () => {
  assert.deepEqual(['1_Brief.md', '2_Research.md', '3_Production_Bible.md', '4_Script.txt', '5_Shots.md', 'Extras/YouTube_Metadata.md'].map(stepOfPackageFile), [1, 2, 3, 4, 4, 6]);
  const files = packageFiles(run());
  assert.deepEqual(filesToWrite({ approved: [] }, files), []);
  assert.deepEqual(filesToWrite({ approved: [1] }, files).map((file) => file.name), ['1_Brief.md']);
  assert.deepEqual(filesToWrite({ approved: [1, 2, 3, 4] }, files).map((file) => file.name), ['1_Brief.md', '2_Research.md', '3_Production_Bible.md', '4_Script.txt', '5_Shots.md']);
});

test('writing puts the files in the script folder of the film folder, keeps the folder of a film that has one, and says when a write fails', async () => {
  const calls: Array<{ folderPath: string; relativePath: string; data: string }> = [];
  const bridge = { writeProjectFile: async (payload: { folderPath: string; relativePath: string; data: string }) => { calls.push(payload); return { ok: true }; } };
  const film = run({ approved: [1, 2] });
  const result = await writeFilmFiles(film, packageFiles(film), '/m', bridge);
  assert.equal(result.folder, '/m/why-kites-fly-on-makar-sankranti-23xy');
  assert.deepEqual(result.written, ['1_Brief.md', '2_Research.md']);
  assert.deepEqual(calls.map((call) => call.relativePath), ['script/1_Brief.md', 'script/2_Research.md']);
  assert.ok(calls.every((call) => call.folderPath === result.folder));
  assert.match(calls[0].data, /^# Brief/);
  calls.length = 0;
  const moved = await writeFilmFiles({ ...film, folder: '/elsewhere/film' }, packageFiles(film), '/m', bridge);
  assert.equal(moved.folder, '/elsewhere/film', 'a film keeps the folder it has, even if the master folder changed');
  await assert.rejects(writeFilmFiles(film, packageFiles(film), '/m', { writeProjectFile: async () => ({ ok: false }) }), /could not be written/);
});
