import test from 'node:test';
import assert from 'node:assert/strict';
import { diffSnapshots, listSnapshots, MAX_AUTO_SNAPSHOTS, restoreSnapshot, takeSnapshot } from './versionHistory.ts';
import type { AuteurScriptState } from './types.ts';

const emptyState = (scriptText = 'S1 Hello.\n'): AuteurScriptState => ({ scriptText, savedDocuments: [], snapshots: [] });

// ---- takeSnapshot ---------------------------------------------------------------------------------------------------------------

test('takeSnapshot appends a snapshot of the current scriptText', () => {
  const state = emptyState('S1 Hello.\n');
  const next = takeSnapshot(state, 'manual', 'My label');
  assert.equal(next.snapshots?.length, 1);
  assert.equal(next.snapshots?.[0].scriptText, 'S1 Hello.\n');
  assert.equal(next.snapshots?.[0].kind, 'manual');
  assert.equal(next.snapshots?.[0].label, 'My label');
  assert.ok(next.snapshots?.[0].id);
  assert.ok(next.snapshots?.[0].createdAt);
});

test('takeSnapshot does not mutate the original state', () => {
  const state = emptyState();
  const next = takeSnapshot(state, 'manual');
  assert.equal(state.snapshots?.length, 0);
  assert.equal(next.snapshots?.length, 1);
  assert.notEqual(state, next);
});

test('takeSnapshot omits label when none is given', () => {
  const next = takeSnapshot(emptyState(), 'auto');
  assert.equal('label' in (next.snapshots?.[0] ?? {}), false);
});

test('takeSnapshot: exactly 31 autos added one at a time evicts only the oldest auto (FIFO)', () => {
  let state = emptyState();
  for (let index = 0; index < 31; index += 1) {
    state = takeSnapshot({ ...state, scriptText: `S1 version ${index}.\n` }, 'auto');
  }
  const autos = (state.snapshots ?? []).filter((entry) => entry.kind === 'auto');
  assert.equal(autos.length, MAX_AUTO_SNAPSHOTS);
  // The 0th (oldest) was evicted; the 1st..30th remain.
  assert.equal(autos[0].scriptText, 'S1 version 1.\n');
  assert.equal(autos[autos.length - 1].scriptText, 'S1 version 30.\n');
});

test('takeSnapshot: manual and pre-restore snapshots are never evicted and do not count toward the cap', () => {
  let state = emptyState();
  state = takeSnapshot(state, 'manual', 'Keep me');
  state = takeSnapshot(state, 'pre-restore');
  for (let index = 0; index < 35; index += 1) {
    state = takeSnapshot({ ...state, scriptText: `S1 v${index}.\n` }, 'auto');
  }
  const kinds = (state.snapshots ?? []).map((entry) => entry.kind);
  assert.equal(kinds.filter((kind) => kind === 'manual').length, 1);
  assert.equal(kinds.filter((kind) => kind === 'pre-restore').length, 1);
  assert.equal(kinds.filter((kind) => kind === 'auto').length, MAX_AUTO_SNAPSHOTS);
  const manual = (state.snapshots ?? []).find((entry) => entry.kind === 'manual');
  assert.equal(manual?.label, 'Keep me');
});

test('takeSnapshot: the 30th auto snapshot does not trigger eviction, the 31st does', () => {
  let state = emptyState();
  for (let index = 0; index < 30; index += 1) state = takeSnapshot(state, 'auto');
  assert.equal((state.snapshots ?? []).length, 30);
  const firstId = state.snapshots?.[0].id;
  state = takeSnapshot(state, 'auto');
  assert.equal((state.snapshots ?? []).length, 30);
  assert.notEqual(state.snapshots?.[0].id, firstId, 'the oldest auto was evicted');
});

// ---- restoreSnapshot --------------------------------------------------------------------------------------------------------------

test('restoreSnapshot sets scriptText and takes exactly one pre-restore snapshot of the current text', () => {
  let state = emptyState('S1 original.\n');
  state = takeSnapshot(state, 'manual', 'checkpoint');
  const targetId = state.snapshots?.[0].id as string;
  state = { ...state, scriptText: 'S1 changed.\n' };
  const restored = restoreSnapshot(state, targetId);
  assert.equal(restored.scriptText, 'S1 original.\n');
  const preRestores = (restored.snapshots ?? []).filter((entry) => entry.kind === 'pre-restore');
  assert.equal(preRestores.length, 1);
  assert.equal(preRestores[0].scriptText, 'S1 changed.\n');
});

test('restoreSnapshot with an unknown id is a no-op: no pre-restore snapshot, state unchanged', () => {
  const state = emptyState('S1 original.\n');
  const result = restoreSnapshot(state, 'does-not-exist');
  assert.equal(result, state);
  assert.equal((result.snapshots ?? []).length, 0);
});

test('restoring from an empty snapshot list is a no-op', () => {
  const state = emptyState();
  const result = restoreSnapshot(state, 'anything');
  assert.deepEqual(result, state);
});

test('restoreSnapshot can restore to a snapshot taken before other snapshots existed', () => {
  let state = emptyState('S1 v0.\n');
  state = takeSnapshot(state, 'auto');
  const firstId = state.snapshots?.[0].id as string;
  state = { ...state, scriptText: 'S1 v1.\n' };
  state = takeSnapshot(state, 'auto');
  state = { ...state, scriptText: 'S1 v2.\n' };
  const restored = restoreSnapshot(state, firstId);
  assert.equal(restored.scriptText, 'S1 v0.\n');
});

// ---- diffSnapshots ----------------------------------------------------------------------------------------------------------------

test('diffSnapshots: identical texts give zero added/removed and sameLength true', () => {
  const text = 'line one\nline two\n';
  assert.deepEqual(diffSnapshots(text, text), { added: 0, removed: 0, sameLength: true });
});

test('diffSnapshots: fully different texts count every line as added and removed', () => {
  const result = diffSnapshots('a\nb\n', 'c\nd\ne\n');
  assert.equal(result.added, 3);
  assert.equal(result.removed, 2);
  assert.equal(result.sameLength, false);
});

test('diffSnapshots: partially overlapping texts count only the differing lines', () => {
  const oldText = 'keep\nremove me\nkeep2\n';
  const newText = 'keep\nkeep2\nadd me\n';
  const result = diffSnapshots(oldText, newText);
  assert.equal(result.added, 1);
  assert.equal(result.removed, 1);
});

test('diffSnapshots: a duplicated line counts the extra copy as added', () => {
  const result = diffSnapshots('one\n', 'one\none\n');
  assert.equal(result.added, 1);
  assert.equal(result.removed, 0);
});

test('diffSnapshots: sameLength tracks line count, not content', () => {
  const result = diffSnapshots('a\nb\n', 'c\nd\n');
  assert.equal(result.sameLength, true);
  assert.equal(result.added, 2);
  assert.equal(result.removed, 2);
});

test('diffSnapshots: empty-to-empty is a no-op', () => {
  assert.deepEqual(diffSnapshots('', ''), { added: 0, removed: 0, sameLength: true });
});

// ---- listSnapshots ------------------------------------------------------------------------------------------------------------------

test('listSnapshots omits scriptText and lists newest first', async () => {
  let state = emptyState();
  state = takeSnapshot(state, 'manual', 'first');
  await new Promise((resolve) => setTimeout(resolve, 2));
  state = takeSnapshot(state, 'auto');
  await new Promise((resolve) => setTimeout(resolve, 2));
  state = takeSnapshot(state, 'manual', 'third');
  const list = listSnapshots(state);
  assert.equal(list.length, 3);
  assert.equal(list[0].label, 'third');
  assert.equal(list[list.length - 1].label, 'first');
  assert.equal('scriptText' in list[0], false);
});

test('listSnapshots on an empty state returns an empty list', () => {
  assert.deepEqual(listSnapshots(emptyState()), []);
});

test('listSnapshots keeps newest-first ordering even when several snapshots share one timestamp', () => {
  let state = emptyState();
  for (let index = 0; index < 5; index += 1) state = takeSnapshot({ ...state, scriptText: `v${index}` }, 'auto');
  const list = listSnapshots(state);
  // Whatever the exact timestamps, the snapshot taken last (v4's snapshot) must not be sorted
  // behind one taken earlier when timestamps tie, i.e. order must be a valid "newest first" order
  // consistent with insertion for same-millisecond entries.
  const ids = (state.snapshots ?? []).map((entry) => entry.id);
  assert.deepEqual(list.map((entry) => entry.id), [...ids].reverse());
});

test('listSnapshots handles missing snapshots field as empty', () => {
  const state: AuteurScriptState = { scriptText: 'x' };
  assert.deepEqual(listSnapshots(state), []);
});
