import test from 'node:test';
import assert from 'node:assert/strict';
import { deleteDocument, filterDocumentsByTag, getDocumentText, listDocuments, saveDocument, searchDocuments } from './scriptLibrary.ts';
import type { AuteurScriptState } from './types.ts';

const emptyState = (): AuteurScriptState => ({ scriptText: '', savedDocuments: [], snapshots: [] });

// ---- saveDocument -------------------------------------------------------------------------------------------------------------

test('saveDocument adds a new entry with id, name, scriptText and updatedAt', () => {
  const state = saveDocument(emptyState(), 'My Script', 'S1 hello.\n');
  assert.equal(state.savedDocuments?.length, 1);
  const entry = state.savedDocuments?.[0];
  assert.equal(entry?.name, 'My Script');
  assert.equal(entry?.scriptText, 'S1 hello.\n');
  assert.ok(entry?.id);
  assert.ok(entry?.updatedAt);
});

test('saveDocument does not mutate the original state', () => {
  const state = emptyState();
  const next = saveDocument(state, 'A', 'text');
  assert.equal(state.savedDocuments?.length, 0);
  assert.notEqual(state, next);
});

test('saveDocument stores folder and tags when given', () => {
  const state = saveDocument(emptyState(), 'A', 'text', 'Drafts', ['noir', 'short']);
  assert.equal(state.savedDocuments?.[0].folder, 'Drafts');
  assert.deepEqual(state.savedDocuments?.[0].tags, ['noir', 'short']);
});

test('saveDocument omits folder/tags when not given', () => {
  const state = saveDocument(emptyState(), 'A', 'text');
  assert.equal('folder' in (state.savedDocuments?.[0] ?? {}), false);
  assert.equal('tags' in (state.savedDocuments?.[0] ?? {}), false);
});

test('saveDocument with an existing name overwrites text/folder/tags/updatedAt, keeping the id', () => {
  let state = saveDocument(emptyState(), 'My Script', 'v1', 'Drafts', ['a']);
  const id = state.savedDocuments?.[0].id;
  state = saveDocument(state, 'My Script', 'v2', 'Final', ['b', 'c']);
  assert.equal(state.savedDocuments?.length, 1);
  assert.equal(state.savedDocuments?.[0].id, id);
  assert.equal(state.savedDocuments?.[0].scriptText, 'v2');
  assert.equal(state.savedDocuments?.[0].folder, 'Final');
  assert.deepEqual(state.savedDocuments?.[0].tags, ['b', 'c']);
});

test('saveDocument name match is case-sensitive and exact', () => {
  let state = saveDocument(emptyState(), 'My Script', 'v1');
  state = saveDocument(state, 'my script', 'v2');
  assert.equal(state.savedDocuments?.length, 2);
});

test('saveDocument falls back to "Untitled script" for a blank name', () => {
  const state = saveDocument(emptyState(), '   ', 'text');
  assert.equal(state.savedDocuments?.[0].name, 'Untitled script');
});

test('saveDocument can overwrite and drop a previous folder/tags by omitting them', () => {
  let state = saveDocument(emptyState(), 'A', 'v1', 'Drafts', ['x']);
  state = saveDocument(state, 'A', 'v2');
  assert.equal('folder' in (state.savedDocuments?.[0] ?? {}) ? state.savedDocuments?.[0].folder : undefined, undefined);
});

// ---- deleteDocument -----------------------------------------------------------------------------------------------------------

test('deleteDocument removes the matching entry', () => {
  let state = saveDocument(emptyState(), 'A', 'a');
  state = saveDocument(state, 'B', 'b');
  const idToDelete = state.savedDocuments?.[0].id as string;
  state = deleteDocument(state, idToDelete);
  assert.equal(state.savedDocuments?.length, 1);
  assert.equal(state.savedDocuments?.[0].name, 'B');
});

test('deleteDocument with an unknown id is a no-op', () => {
  const state = saveDocument(emptyState(), 'A', 'a');
  const result = deleteDocument(state, 'nope');
  assert.equal(result, state);
});

test('deleteDocument on an empty list is a no-op', () => {
  const state = emptyState();
  assert.equal(deleteDocument(state, 'x'), state);
});

// ---- listDocuments ------------------------------------------------------------------------------------------------------------

test('listDocuments omits scriptText and lists newest first', async () => {
  let state = saveDocument(emptyState(), 'First', 'a');
  await new Promise((resolve) => setTimeout(resolve, 2));
  state = saveDocument(state, 'Second', 'b');
  const list = listDocuments(state);
  assert.equal(list.length, 2);
  assert.equal(list[0].name, 'Second');
  assert.equal(list[1].name, 'First');
  assert.equal('scriptText' in list[0], false);
});

test('listDocuments includes folder/tags only when present', () => {
  let state = saveDocument(emptyState(), 'A', 'a', 'Drafts', ['x']);
  state = saveDocument(state, 'B', 'b');
  const list = listDocuments(state);
  const a = list.find((entry) => entry.name === 'A');
  const b = list.find((entry) => entry.name === 'B');
  assert.equal(a?.folder, 'Drafts');
  assert.deepEqual(a?.tags, ['x']);
  assert.equal('folder' in (b ?? {}), false);
});

test('listDocuments on an empty state returns an empty list', () => {
  assert.deepEqual(listDocuments(emptyState()), []);
});

// ---- getDocumentText ----------------------------------------------------------------------------------------------------------

test('getDocumentText returns the text of a saved document by id', () => {
  const state = saveDocument(emptyState(), 'A', 'the text');
  const id = state.savedDocuments?.[0].id as string;
  assert.equal(getDocumentText(state, id), 'the text');
});

test('getDocumentText returns null for an unknown id', () => {
  const state = saveDocument(emptyState(), 'A', 'the text');
  assert.equal(getDocumentText(state, 'nope'), null);
});

test('getDocumentText on an empty state returns null', () => {
  assert.equal(getDocumentText(emptyState(), 'x'), null);
});

// ---- searchDocuments -----------------------------------------------------------------------------------------------------------

test('searchDocuments matches name case-insensitively', () => {
  const state = saveDocument(emptyState(), 'Midnight Noir', 'a');
  assert.equal(searchDocuments(state, 'noir').length, 1);
  assert.equal(searchDocuments(state, 'NOIR').length, 1);
  assert.equal(searchDocuments(state, 'comedy').length, 0);
});

test('searchDocuments matches tags case-insensitively', () => {
  const state = saveDocument(emptyState(), 'A', 'a', undefined, ['Thriller']);
  assert.equal(searchDocuments(state, 'thriller').length, 1);
});

test('searchDocuments with an empty query returns everything, newest first', async () => {
  let state = saveDocument(emptyState(), 'A', 'a');
  await new Promise((resolve) => setTimeout(resolve, 2));
  state = saveDocument(state, 'B', 'b');
  const result = searchDocuments(state, '');
  assert.equal(result.length, 2);
  assert.equal(result[0].name, 'B');
});

test('searchDocuments with a blank (whitespace) query returns everything', () => {
  const state = saveDocument(emptyState(), 'A', 'a');
  assert.equal(searchDocuments(state, '   ').length, 1);
});

test('searchDocuments on an empty state returns an empty list', () => {
  assert.deepEqual(searchDocuments(emptyState(), 'x'), []);
});

// ---- filterDocumentsByTag ------------------------------------------------------------------------------------------------------

test('filterDocumentsByTag matches an exact tag, case-insensitively', () => {
  let state = saveDocument(emptyState(), 'A', 'a', undefined, ['Noir', 'Short']);
  state = saveDocument(state, 'B', 'b', undefined, ['Comedy']);
  const result = filterDocumentsByTag(state, 'noir');
  assert.equal(result.length, 1);
  assert.equal(result[0].name, 'A');
});

test('filterDocumentsByTag does not substring-match (exact tag only)', () => {
  const state = saveDocument(emptyState(), 'A', 'a', undefined, ['Noirish']);
  assert.equal(filterDocumentsByTag(state, 'noir').length, 0);
});

test('filterDocumentsByTag with no documents carrying the tag returns empty', () => {
  const state = saveDocument(emptyState(), 'A', 'a');
  assert.deepEqual(filterDocumentsByTag(state, 'noir'), []);
});

test('filterDocumentsByTag with a blank tag returns an empty list', () => {
  const state = saveDocument(emptyState(), 'A', 'a', undefined, ['Noir']);
  assert.deepEqual(filterDocumentsByTag(state, '   '), []);
});
