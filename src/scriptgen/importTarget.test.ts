import assert from 'node:assert/strict';
import test from 'node:test';
import { checkNewProject, defaultProjectName, MAX_PROJECT_NAME, NEW_PROJECT_NEEDS_DESKTOP, resolveTarget, targetOptions, wantsFilmProject } from './importTarget.ts';

test('importTarget: desktop with an open project offers both and defaults to update', () => {
  const options = targetOptions({ hasOpenProject: true, desktop: true });
  assert.deepEqual(options.choices.map((c) => [c.id, c.available]), [['update', true], ['new', true]]);
  assert.equal(options.selected, 'update');
});

test('importTarget: the web build disables the new project with a reason', () => {
  const options = targetOptions({ hasOpenProject: true, desktop: false });
  const created = options.choices.find((c) => c.id === 'new')!;
  assert.equal(created.available, false);
  assert.equal(created.reason, NEW_PROJECT_NEEDS_DESKTOP);
  assert.equal(options.selected, 'update');
  assert.equal(resolveTarget('new', options), 'update');
});

test('importTarget: with no open project the new project is the default; with nothing possible there is no choice', () => {
  assert.equal(targetOptions({ hasOpenProject: false, desktop: true }).selected, 'new');
  const none = targetOptions({ hasOpenProject: false, desktop: false });
  assert.equal(none.selected, null);
  assert.equal(resolveTarget('update', none), null);
});

test('importTarget: a chosen target is kept while it is available', () => {
  const options = targetOptions({ hasOpenProject: true, desktop: true });
  assert.equal(resolveTarget('new', options), 'new');
  assert.equal(resolveTarget(null, options), 'update');
});

test('importTarget: the default name comes from the package title, then the topic', () => {
  assert.equal(defaultProjectName('  Why kites fly ', 'kites'), 'Why kites fly');
  assert.equal(defaultProjectName('', 'Kites topic'), 'Kites topic');
  assert.equal(defaultProjectName(undefined, undefined), 'Untitled Project');
  assert.equal(defaultProjectName('x'.repeat(300), '').length, MAX_PROJECT_NAME);
});

test('importTarget: a new project needs a name and a folder', () => {
  assert.equal(checkNewProject('Kites', 'F:\\Projects\\Kites').ok, true);
  assert.equal(checkNewProject('  Kites  ', 'F:\\p').name, 'Kites');
  const blank = checkNewProject('   ', 'F:\\p');
  assert.equal(blank.ok, false);
  assert.match(blank.nameError, /name/);
  const noFolder = checkNewProject('Kites', null);
  assert.equal(noFolder.ok, false);
  assert.match(noFolder.folderError, /folder/);
  assert.equal(checkNewProject('y'.repeat(MAX_PROJECT_NAME + 1), 'F:\\p').ok, false);
});

test('a film with its own folder starts on a new project there, unless that would lose or repeat work', () => {
  const base = { filmFolder: 'F:\\films\\fox', importedBefore: false, openFolder: 'F:\\other', openHasContent: true };
  assert.equal(wantsFilmProject(base), true);
  assert.equal(wantsFilmProject({ ...base, openFolder: 'f:/films/fox/' }), false);
  assert.equal(wantsFilmProject({ ...base, importedBefore: true }), false);
  assert.equal(wantsFilmProject({ ...base, filmFolder: undefined }), false);
  // An open project that was never saved and has work in it is not left behind.
  assert.equal(wantsFilmProject({ ...base, openFolder: null }), false);
  assert.equal(wantsFilmProject({ ...base, openFolder: null, openHasContent: false }), true);
  assert.equal(targetOptions({ hasOpenProject: true, desktop: true, preferNew: true }).selected, 'new');
  assert.equal(targetOptions({ hasOpenProject: true, desktop: false, preferNew: true }).selected, 'update');
});
