import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { remapLinkedShotNumbers } from './shotLinks.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('a Camera plan shot follows its storyboard shot when shots are renumbered (audit F-0066)', () => {
  const state = { stage: { shots: [{ id: 'a', storyboardShot: 2 }, { id: 'b', storyboardShot: null }] } };
  const next = remapLinkedShotNumbers(state, new Map([[2, 3]]));
  assert.equal(next.stage.shots[0].storyboardShot, 3);
  assert.equal(next.stage.shots[1].storyboardShot, null);
  assert.match(read('../App.tsx'), /setSetDesignState\(\(previous\) => remapLinkedShotNumbers/);
});

test('a drag in the 3D blockout calls the newest callback (audit F-0067)', () => {
  const view = read('../components/SceneMap3DView.tsx');
  assert.match(view, /onMoveRef\.current\(drag\.id/);
  assert.doesNotMatch(view, /\bonMoveElement\(drag\.id/);
});

test('a second send makes the camera pictures again, except those saved with the Frame button (audit F-0068)', () => {
  for (const path of ['../shotdesigner/ui/ScenePlanPanels.tsx']) {
    assert.match(read(path), /s\.frameKept && s\.frameUrl/);
    assert.match(read(path), /frameAuto: true/);
  }
  assert.match(read('../shotdesigner/commands.ts'), /patch\.frameKept =/);
});
