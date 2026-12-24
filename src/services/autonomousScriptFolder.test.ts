import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveScriptFolder, type ScriptFolderReader } from './autonomousScriptFolder.ts';

/** Paths ending in "/" are folders. */
const reader = (paths: string[], shots = false): ScriptFolderReader => ({
  hasShots: async () => shots,
  listDir: async (dir) => {
    const out = paths.flatMap((path) => {
      const rest = path.startsWith(`${dir}/`) ? path.slice(dir.length + 1) : '';
      const name = rest.replace(/\/$/, '');
      return name && !name.includes('/') ? [{ name, path: `${dir}/${name}`, isDir: path.endsWith('/') }] : [];
    });
    return out;
  },
});

test('a project whose shots are imported is not asked: Output goes inside it', async () => {
  assert.equal(await resolveScriptFolder('F:/film', reader([], true)), 'F:/film/script');
});

test('the script is found in the project, then in its one film folder, then in the folder itself', async () => {
  assert.equal(await resolveScriptFolder('F:/film', reader(['F:/film/script/', 'F:/film/script/5_Shots.md'])), 'F:/film/script');
  assert.equal(await resolveScriptFolder('F:/film', reader(['F:/film/fox-5a32/', 'F:/film/fox-5a32/script/', 'F:/film/fox-5a32/script/4_Script.txt'])), 'F:/film/fox-5a32/script');
  assert.equal(await resolveScriptFolder('F:/film', reader(['F:/film/4_Script.txt'])), 'F:/film');
});

test('with no script, or with several films, the person is asked', async () => {
  assert.equal(await resolveScriptFolder('F:/film', reader(['F:/film/media/'])), null);
  const two = ['a', 'b'].flatMap((n) => [`F:/all/${n}/`, `F:/all/${n}/script/`, `F:/all/${n}/script/5_Shots.md`]);
  assert.equal(await resolveScriptFolder('F:/all', reader(two)), null);
});
