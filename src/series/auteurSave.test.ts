// Plan 108, stage 7: the Blueprint goes into the Auteur script library under "<Series> S01E08 - Title".
import assert from 'node:assert/strict';
import test from 'node:test';
import { EMPTY_AUTEUR_SCRIPT_STATE } from '../auteurScript/types.ts';
import { auteurLibraryName, libraryEntryNamed, saveIntoLibrary, selectLibraryScript } from './auteurSave.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';

const series = newSeries('Lantern Street', { seasons: [newSeason(1, [newEpisode({ id: 'a', title: 'The Gate' }), newEpisode({ id: 'b', title: '  ' })])] }, '2026-12-26T10:00:00.000Z');

test('the library name: series, season and episode number, then the title', () => {
  assert.equal(auteurLibraryName(series, 'a'), 'Lantern Street S01E01 - The Gate');
  assert.equal(auteurLibraryName(series, 'b'), 'Lantern Street S01E02');
  assert.equal(auteurLibraryName(series, 'gone'), 'Lantern Street');
});

test('a new name adds an entry, selects it and keeps the script that was open as a snapshot', () => {
  const start = { ...EMPTY_AUTEUR_SCRIPT_STATE, scriptText: '[INTENT]\nold script' };
  const done = saveIntoLibrary(start, 'Lantern Street S01E01 - The Gate', '[INTENT]\nnew', 'Lantern Street')!;
  assert.equal(done.replaced, false);
  assert.equal(done.state.scriptText, '[INTENT]\nnew');
  assert.equal(done.state.savedDocuments!.length, 1);
  assert.deepEqual([done.state.savedDocuments![0].folder, done.state.savedDocuments![0].tags], ['Lantern Street', ['series']]);
  assert.equal(done.state.savedDocuments![0].id, done.id);
  assert.equal(done.state.snapshots![0].scriptText, '[INTENT]\nold script');
  assert.equal(start.savedDocuments?.length ?? 0, 0, 'the state that was passed in is not changed');
});

test('the same name is found first, and saving it again replaces the text and keeps the id', () => {
  const first = saveIntoLibrary(EMPTY_AUTEUR_SCRIPT_STATE, 'N', 'one')!;
  assert.deepEqual(libraryEntryNamed(first.state, ' N '), { id: first.id, name: 'N' });
  assert.equal(libraryEntryNamed(first.state, 'n'), null);
  const second = saveIntoLibrary(first.state, 'N', 'two')!;
  assert.equal(second.replaced, true);
  assert.equal(second.id, first.id);
  assert.equal(second.state.savedDocuments!.length, 1);
  assert.equal(second.state.savedDocuments![0].scriptText, 'two');
  assert.equal(second.state.scriptText, 'two');
});

test('selecting: an unknown id changes nothing, the same text adds no snapshot', () => {
  const first = saveIntoLibrary(EMPTY_AUTEUR_SCRIPT_STATE, 'N', 'one')!;
  assert.equal(selectLibraryScript(first.state, 'nope'), null);
  const again = selectLibraryScript(first.state, first.id)!;
  assert.equal(again.snapshots?.length, first.state.snapshots?.length);
});
