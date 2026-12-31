// Audit WP-45: node setups stay with the project (F-0148), the board starts from what is shown (F-0229),
// and Node Studio's viewer is what Render Still writes (F-0150).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withField } from './savedPageState.ts';

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('a change is made to what is saved, or to the starting value when nothing is', () => {
  assert.deepEqual(withField<number[]>(undefined, 'list', (list) => [...list, 2], [1]), { list: [1, 2] });
  assert.deepEqual(withField<number[]>({ list: [5], other: 1 }, 'list', (list) => [...list, 6], [1]), { list: [5, 6], other: 1 });
});

test('both node tools keep their graph with the project', () => {
  for (const file of ['components/CompositingNodeStudioView.tsx', 'components/NatronCompositorPanel.tsx']) assert.match(read(file), /useSavedField<NatronCompositorGraph>\(saved, /);
  assert.match(read('App.tsx'), /compositingGraphs/);
});

test('the first change of an old moodboard starts from the board that is shown', () => {
  assert.match(read('workspaces/MoodboardWorkspace.tsx'), /updater\(boardOf\(prev\)\)/);
  assert.match(read('workspaces/MoodboardWorkspace.tsx'), /const board = useMemo\(\(\): CategorizedMoodboard => boardOf\(/);
});

test('Node Studio starts with the green keyer off and shows its own render as the preview', () => {
  const studio = read('components/CompositingNodeStudioView.tsx');
  assert.match(studio, /'keyer-fg', \{ disabled: true \}/);
  assert.match(studio, /composeViewer\(drawn\)/);
  assert.match(studio, /composeViewer\(canvas/);
  assert.doesNotMatch(studio, /alt="Composite foreground"/);
});
