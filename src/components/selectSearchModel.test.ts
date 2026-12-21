import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_OPTIONS_FOR_SEARCH, choicesFor, shouldSearch, startIndex, stepRow, type SelectChoice } from './selectSearchModel.ts';

const facts = { multiple: false, size: 0, disabled: false, optionCount: 30, optOut: false };
const choice = (index: number, label: string, extra: Partial<SelectChoice> = {}): SelectChoice => ({ index, value: `v${index}`, label, ...extra });

test('a long plain dropdown gets the search, short ones, list boxes, multi-selects, disabled and opted-out ones do not', () => {
  assert.equal(shouldSearch(facts), true);
  assert.equal(shouldSearch({ ...facts, optionCount: MIN_OPTIONS_FOR_SEARCH - 1 }), false);
  assert.equal(shouldSearch({ ...facts, optionCount: MIN_OPTIONS_FOR_SEARCH }), true);
  assert.equal(shouldSearch({ ...facts, multiple: true }), false);
  assert.equal(shouldSearch({ ...facts, size: 5 }), false);
  assert.equal(shouldSearch({ ...facts, disabled: true }), false);
  assert.equal(shouldSearch({ ...facts, optOut: true }), false);
});

test('typed words must all appear in the label or its group, in any order and case', () => {
  const list = [choice(0, 'Space Adventures'), choice(1, 'Animal Stories'), choice(2, 'Moral & Life Lesson', { group: 'Kids' }), choice(3, 'Adventure & Fantasy')];
  assert.deepEqual(choicesFor(list, '').length, 4);
  assert.deepEqual(choicesFor(list, 'adv').map((entry) => entry.index), [0, 3]);
  assert.deepEqual(choicesFor(list, 'stories animal').map((entry) => entry.index), [1]);
  assert.deepEqual(choicesFor(list, 'kids').map((entry) => entry.index), [2]);
  assert.deepEqual(choicesFor(list, 'maharana'), []);
  assert.deepEqual(choicesFor(list, 'v2'), [], 'the value is not searched, only what is shown');
});

test('the first row is the current choice with no search, the first match while searching', () => {
  const list = [choice(0, 'A'), choice(1, 'B', { disabled: true }), choice(2, 'C')];
  assert.equal(startIndex(list, 'v2', ''), 2);
  assert.equal(startIndex(list, 'zzz', ''), -1);
  assert.equal(startIndex(list.slice(1), 'v2', 'c'), 1);
  assert.equal(startIndex([choice(1, 'B', { disabled: true })], 'v1', 'b'), -1);
});

test('arrow keys skip disabled rows and wrap', () => {
  const list = [choice(0, 'A'), choice(1, 'B', { disabled: true }), choice(2, 'C')];
  assert.equal(stepRow(list, 0, 1), 2);
  assert.equal(stepRow(list, 2, 1), 0);
  assert.equal(stepRow(list, 0, -1), 2);
  assert.equal(stepRow([], 0, 1), -1);
  assert.equal(stepRow([choice(0, 'A', { disabled: true })], 0, 1), -1);
});
