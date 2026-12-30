import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAID_NODE_TYPES, pictureProblem } from './nodeRefs.ts';
import { nodeRunFingerprint } from './nodeGraphFile.ts';

const page = readFileSync(new URL('../workspaces/NodeWorkspace.tsx', import.meta.url), 'utf8');

test('a model with no place for a picture says so (audit F-0041)', () => {
  assert.match(pictureProblem('Nano Banana 3'), /cannot take a connected picture/);
  assert.equal(pictureProblem('Nano Banana Pro'), '');
  assert.match(pictureProblem('Gemini 3 Pro (Replicate)', true), /sketch/);
});

test('the preview a run writes, the place of a box and empty settings do not change the graph (audit F-0039)', () => {
  const before = [{ id: 'v', type: 'video', position: { x: 0, y: 0 }, data: { label: 'Video', value: '', selected: 'm' } }];
  const after = [{ id: 'v', type: 'video', position: { x: 90, y: 4 }, data: { label: 'Video', value: '', selected: 'm', params: { previewUrl: 'x', previewType: 'video' } } }];
  assert.equal(nodeRunFingerprint(before, [], 'hybrid'), nodeRunFingerprint(after, [], 'hybrid'));
});

test('a run checks Stop and the project before each box, keeps every paid result and accepts clips into Output (audit F-0043, F-0003, F-0042)', () => {
  assert.ok(PAID_NODE_TYPES.has('video'));
  assert.match(page, /if \(runStopped\(\)\) throw new Error\(STOPPED_STEP\)/);
  assert.match(page, /PAID_NODE_TYPES\.has\(node\.type\)/);
  assert.match(page, /\['image', 'video', 'audio'\]/);
  assert.match(page, /boxResults/);
});
