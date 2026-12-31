import test from 'node:test';
import assert from 'node:assert/strict';
import { convertOldSetups, needsConversion } from './oldCompositeSetups.ts';
import { createNatronCompositeTemplate, updateNatronNode } from '../../utils/natronCompositorGraph.ts';
import { sanitizeComposition } from './compPersist.ts';

const media: any[] = [{ id: 'bg', name: 'sky', type: 'image', width: 800, height: 600 }, { id: 'fg', name: 'actor', type: 'image' }];
const graph = () => {
  let g = createNatronCompositeTemplate({ backgroundMediaId: 'bg', foregroundMediaId: 'fg' });
  g = updateNatronNode(g, 'grade-fg', { params: { exposure: 1, gamma: 2, saturation: 0.5 } });
  return updateNatronNode(g, 'transform-fg', { params: { translateX: 10, scale: 0.5 } });
};

test('a saved setup becomes a composition with its plates, key, grade, transform and merge', () => {
  const { comps, dropped } = convertOldSetups({ studioGraph: graph(), studioEffects: [{ id: 'glow', label: 'Glow', instanceId: 'g1', kind: 'effect' }] }, media);
  const [comp] = comps;
  assert.deepEqual([comps.length, comp.width, comp.height], [1, 800, 600]);
  assert.deepEqual(comp.nodes.filter((n) => n.type === 'media').map((n) => n.mediaId), ['bg', 'fg']);
  const by = (op: string) => comp.nodes.find((n) => n.params.op === op)!;
  assert.equal(by('ChromaKeyer').params.screenColor_g, 1);
  assert.equal(by('Grade').params.multiply_r, 2);
  assert.equal(by('Grade').params.gamma_b, 2);
  assert.equal(by('Saturation').params.saturation, 0.5);
  assert.equal(comp.nodes.find((n) => n.type === 'transform')!.params.scale, 0.5);
  assert.equal(comp.nodes.find((n) => n.type === 'merge')!.params.opacity, 0.8);
  assert.deepEqual(dropped, ['Glow']);
  // Every link survives the check a stored composition goes through.
  assert.deepEqual(sanitizeComposition(JSON.parse(JSON.stringify(comp)))!.nodes.map((n) => n.inputs), comp.nodes.map((n) => n.inputs));
});

test('both tools give one composition each; a converted project or an empty setup gives none', () => {
  assert.equal(convertOldSetups({ studioGraph: graph(), natron: graph() }, media).comps.length, 2);
  assert.equal(needsConversion({ natron: graph(), convertedAt: 5 }), false);
  assert.equal(needsConversion({}), false);
  assert.equal(convertOldSetups({ natron: createNatronCompositeTemplate() }, media).comps.length, 0);
});
