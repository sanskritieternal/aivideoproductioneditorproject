// Audit WP-45: page settings stay with the project (F-0148) and the board starts from what is shown (F-0229).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withField } from './savedPageState.ts';

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('a change is made to what is saved, or to the starting value when nothing is', () => {
  assert.deepEqual(withField<number[]>(undefined, 'list', (list) => [...list, 2], [1]), { list: [1, 2] });
  assert.deepEqual(withField<number[]>({ list: [5], other: 1 }, 'list', (list) => [...list, 6], [1]), { list: [5, 6], other: 1 });
});

test('the first change of an old moodboard starts from the board that is shown', () => {
  assert.match(read('workspaces/MoodboardWorkspace.tsx'), /updater\(boardOf\(prev\)\)/);
  assert.match(read('workspaces/MoodboardWorkspace.tsx'), /const board = useMemo\(\(\): CategorizedMoodboard => boardOf\(/);
});

