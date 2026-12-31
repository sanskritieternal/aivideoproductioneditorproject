import test from 'node:test';
import { solid } from './nk/image.ts';
import { runNkOp } from './nk/framework.ts';
import { getNkOp } from './nk/registry.ts';
import assert from 'node:assert/strict';
import { convertOldSetups, needsConversion } from './oldCompositeSetups.ts';
import { createNatronCompositeTemplate, updateNatronNode } from '../../utils/natronCompositorGraph.ts';
import { sanitizeComposition } from './compPersist.ts';

const media: any[] = [{ id: 'bg', name: 'sky', type: 'image', width: 800, height: 600 }, { id: 'fg', name: 'actor', type: 'image' }];
const graph = () => {
  let g = createNatronCompositeTemplate({ backgroundMediaId: 'bg', foregroundMediaId: 'fg' });
  g = updateNatronNode(g, 'grade-fg', { params: { exposure: 1, gamma: 2, saturation: 0.5 } });
  return updateNatronNode(g, 'transform-fg', { params: { translateX: 10, translateY: -20, rotation: 30, scale: 0.5 } });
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
  const move = comp.nodes.find((n) => n.type === 'transform')!.params;
  assert.deepEqual([move.x, move.y, move.rotation, move.scale], [10, -20, 30, 0.5]);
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

// The removed Natron panel graded a pixel so: saturation around Rec 709 luminance, then exposure, then 1/gamma.
const oldPanelGrade = (rgb: number[], exposure: number, gamma: number, saturation: number) => {
  const luma = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  return rgb.map((c) => Math.min(1, Math.pow(Math.max(0, (luma + (c - luma) * saturation) * 2 ** exposure), 1 / gamma)));
};

/** Runs the converted foreground colour nodes, in their order, over one pixel. */
const newGrade = (comp: ReturnType<typeof convertOldSetups>['comps'][number], rgb: number[]) => {
  const env = { w: 1, h: 1, scale: 1, time: 0, fps: 24 };
  let image = solid(1, 1, [rgb[0], rgb[1], rgb[2], 1]);
  for (const node of comp.nodes.filter((n) => n.type === 'nk' && n.params.op !== 'ChromaKeyer')) {
    image = runNkOp(getNkOp(String(node.params.op))!, node.params, { input: image, a: null, mask: null }, env);
  }
  return [0, 1, 2].map((c) => Math.min(1, Math.max(0, image.d[c])));
};

test('a converted grade and saturation give the colours the Natron panel gave', () => {
  for (const [exposure, gamma, saturation] of [[1, 2, 0.5], [-1, 0.5, 1.6], [0.5, 1, 0], [0, 2.2, 1.4], [-0.5, 1.8, 1]]) {
    const g = updateNatronNode(createNatronCompositeTemplate({ backgroundMediaId: 'bg', foregroundMediaId: 'fg' }), 'grade-fg', { params: { exposure, gamma, saturation } });
    const [comp] = convertOldSetups({ natron: g }, media).comps;
    for (const rgb of [[0.8, 0.4, 0.2], [0.1, 0.6, 0.9], [0.5, 0.5, 0.5]]) {
      const want = oldPanelGrade(rgb, exposure, gamma, saturation);
      newGrade(comp, rgb).forEach((value, c) => assert.ok(Math.abs(value - want[c]) < 0.002, `${[exposure, gamma, saturation]} ${rgb} channel ${c}: ${value} instead of ${want[c]}`));
    }
  }
});

test('the Natron panel switches carry over: keyer off, blend mode, merge off, one plate only', () => {
  let g = createNatronCompositeTemplate({ backgroundMediaId: 'bg', foregroundMediaId: 'fg' });
  g = updateNatronNode(g, 'keyer-fg', { disabled: true });
  g = updateNatronNode(g, 'merge-main', { params: { mode: 'screen', opacity: 0.25 } });
  const [comp] = convertOldSetups({ natron: g }, media).comps;
  assert.equal(comp.name, 'From Natron panel');
  assert.equal(comp.nodes.some((n) => n.params.op === 'ChromaKeyer' || n.params.op === 'Grade' || n.params.op === 'Saturation'), false);
  const merge = comp.nodes.find((n) => n.type === 'merge')!;
  assert.deepEqual([merge.params.blend, merge.params.opacity], ['screen', 0.25]);
  const off = convertOldSetups({ natron: updateNatronNode(g, 'merge-main', { disabled: true }) }, media).comps[0];
  assert.equal(off.nodes.find((n) => n.type === 'merge')!.inputs.fg, null);
  const lone = convertOldSetups({ natron: createNatronCompositeTemplate({ backgroundMediaId: 'bg' }) }, media).comps[0];
  assert.deepEqual(lone.nodes.map((n) => n.type), ['media', 'merge', 'output']);
});
