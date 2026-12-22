import assert from 'node:assert/strict';
import test from 'node:test';
import { putAllBack, takeOut } from './removed.ts';
import { amendHistoryState, createHistoryState, pushHistoryState, undoHistoryState } from './historyState.ts';
import { clearNoticeLog, notifyRemoved, subscribeDialogs } from '../services/appDialogs.ts';

const list = (ids: string) => [...ids].map((id) => ({ id }));
const ids = (items: Array<{ id: string }>) => items.map((item) => item.id).join('');

test('an item goes back to its place, once, even when the list changed', () => {
  const out = takeOut(list('abcd'), 'b');
  assert.equal(ids(out.rest), 'acd');
  assert.equal(ids(out.putBack(out.rest)), 'abcd');
  assert.equal(ids(out.putBack(list('acdx'))), 'abcdx');
  assert.equal(ids(out.putBack([])), 'b');
  assert.equal(ids(out.putBack(list('abcd'))), 'abcd');
  assert.equal(takeOut(list('a'), 'z').item, undefined);
});

test('a cleared list comes back before what was added since', () => {
  assert.equal(ids(putAllBack(list('ab'), list('bx'))), 'abx');
});

test('quick changes are one undo step, a pause starts a new one, and bookkeeping makes none', () => {
  let state = createHistoryState('');
  const type = (text: string, now: number) => { state = pushHistoryState(state, text, 100, { ms: 1000, now }); };
  type('a', 0); type('ab', 500); type('abc', 1400); type('abc d', 9000);
  assert.deepEqual(state.past, ['', 'abc']);
  state = amendHistoryState(state, 'abc D');
  assert.equal(state.past.length, 2);
  state = undoHistoryState(state);
  assert.equal(state.present, 'abc');
  type('new', 9100);
  assert.equal(undoHistoryState(state).present, 'abc', 'the first change after an undo is its own step');
});

test('the same "removed" message twice undoes the newest removal', () => {
  clearNoticeLog();
  let notices: Array<{ actions: Array<{ onSelect: () => void }> }> = [];
  const stop = subscribeDialogs((state) => { notices = state.notices; });
  const undone: string[] = [];
  notifyRemoved('Storage link removed.', () => undone.push('first'));
  notifyRemoved('Storage link removed.', () => undone.push('second'));
  assert.equal(notices.length, 1);
  notices[0].actions[0].onSelect();
  assert.deepEqual(undone, ['second']);
  assert.equal(notices.length, 0);
  stop();
});
