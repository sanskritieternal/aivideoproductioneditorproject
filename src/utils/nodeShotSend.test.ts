import test from 'node:test';
import assert from 'node:assert/strict';
import type { ShotPrompt } from '../types';
import { applySends, previewSends } from './nodeShotSend.ts';

const shots = [
  { shotId: 's1', shot: 1, prompt: '', imageUrl: 'https://x/old.png' },
  { shotId: 's2', shot: 2, prompt: '' },
] as unknown as ShotPrompt[];
const nodes = [
  { id: 'm1', type: 'model', data: { label: 'A', params: { shotId: 's1' } } },
  { id: 'm2', type: 'model', data: { label: 'B', params: { shotId: 's1' } } },
  { id: 'v1', type: 'video', data: { label: 'C' } },
  { id: 'p1', type: 'prompt', data: { label: 'P' } },
];
const resultOf = (node: { id: string }) => (node.id === 'v1' ? { url: 'https://x/c.mp4', type: 'video' as const } : { url: `https://x/${node.id}.png`, type: 'image' as const });

test('the preview lists the changes and changes nothing', () => {
  const before = JSON.stringify(shots);
  const rows = previewSends(nodes, shots, resultOf);
  assert.equal(JSON.stringify(shots), before);
  assert.deepEqual(rows.map((r) => [r.nodeId, r.versionsBefore, r.versionAfter]), [['m1', 1, 2], ['m2', 2, 3], ['v1', 0, 0]]);
  assert.equal(rows[0].before, 'https://x/old.png');
  assert.match(rows[0].note ?? '', /later one/);
  assert.match(rows[2].problem ?? '', /Choose a shot/);
});

test('several go at once and keep every earlier version', () => {
  const rows = previewSends(nodes, shots, resultOf, { v1: 's2' });
  const sent = applySends(shots, rows);
  assert.ok(sent.ok);
  assert.deepEqual(sent.shots[0].imageVersions, ['https://x/old.png', 'https://x/m1.png', 'https://x/m2.png']);
  assert.equal(sent.shots[0].imageUrl, 'https://x/m2.png');
  assert.equal(sent.shots[1].videoUrl, 'https://x/c.mp4');
});

test('when one cannot be sent, none is', () => {
  const rows = previewSends(nodes, shots, resultOf, { v1: 's2' });
  const sent = applySends(shots.slice(0, 1), rows);
  assert.equal(sent.ok, false);
  assert.match(previewSends(nodes, shots, resultOf, { v1: 'gone' })[2].problem ?? '', /no longer/);
});
