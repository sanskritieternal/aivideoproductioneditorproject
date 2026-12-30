import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sourceSeconds, splitIntoParts } from './clipLength.ts';
import { dragStepKey } from './dragStep.ts';
import { createHistoryState, pushHistoryState } from '../utils/historyState.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const clip = { id: 'c', start: 10, end: 20, speed: 1, sourceIn: 0, sourceOut: 10, duration: 10 };

test('Auto Cut clips trim the media already there (audit F-0022, F-0023)', () => {
  const panel = read('../components/AutoCutPanel.tsx');
  assert.doesNotMatch(panel, /#t=\$\{seg\.startTime/);
  assert.match(panel, /sourceIn: segment\.startTime/);
});

test('every kept part becomes a clip, one after another (audit F-0025)', () => {
  const parts = splitIntoParts([clip], 'c', [{ startTime: 1, endTime: 3 }, { startTime: 6, endTime: 9 }], 1);
  assert.deepEqual(parts.map((p) => [p.start, p.end, p.sourceIn, p.sourceOut]), [[10, 12, 1, 3], [12, 15, 6, 9]]);
  assert.notEqual(parts[0].id, parts[1].id);
});

test('a picture or title can be made longer (audit F-0024)', () => {
  assert.ok(sourceSeconds({ type: 'image', duration: 5 }, 5) > 3600);
  assert.equal(sourceSeconds({ type: 'video', duration: 5 }, 9), 5);
});

test('one drag is one undo step; a different change is its own (audit F-0049)', () => {
  let state = createHistoryState([{ id: 'c', volume: 0, start: 0 }]);
  const push = (next: Array<{ id: string; volume: number; start: number }>, now: number) => {
    state = pushHistoryState(state, next, 100, { ms: 1000, now, key: dragStepKey(state.present, next) });
  };
  for (let i = 1; i <= 120; i += 1) push([{ id: 'c', volume: i, start: 0 }], i * 10);
  assert.equal(state.past.length, 1);
  push([{ id: 'c', volume: 120, start: 4 }], 1300);
  assert.equal(state.past.length, 2);
  push([], 1310);
  assert.equal(state.past.length, 3);
});
