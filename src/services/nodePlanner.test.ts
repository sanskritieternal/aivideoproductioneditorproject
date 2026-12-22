import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlanPrompt, planGraph, readPlan } from './nodePlanner.ts';

const answer = JSON.stringify({
  name: 'Kite film',
  steps: [
    { id: 'a', type: 'prompt', label: 'Idea', text: 'a red kite over the sea' },
    { id: 'b', type: 'model', label: 'Picture', model: 'flux-2-klein', aspectRatio: '16:9' },
    { id: 'c', type: 'video', label: 'Clip', model: 'veo-3.1-fast' },
    { id: 'd', type: 'output', label: 'Result' },
    { id: 'x', type: 'teleport', label: 'Bad' },
  ],
  links: [{ from: 'a', to: 'b', input: 'prompt' }, { from: 'b', to: 'c', input: 'image' }, { from: 'c', to: 'd', input: 'image' }, { from: 'c', to: 'b', input: 'prompt' }],
});

test('a brief becomes a draft with columns, cost and keys; the model is asked once', async () => {
  let asked = 0;
  const draft = await planGraph('A short clip of a red kite', async (prompt) => { asked += 1; assert.match(prompt, /red kite/); return `\`\`\`json\n${answer}\n\`\`\``; });
  assert.equal(asked, 1);
  assert.deepEqual(draft.nodes.map((n) => n.position.x), [0, 360, 720, 1080]);
  assert.equal(draft.edges.length, 3);
  assert.equal(draft.cost.steps, 2);
  assert.ok(draft.needs.length >= 1);
  assert.match(draft.notes.join('\n'), /teleport/);
});

test('a brief that is too short is not sent, and a useless answer changes nothing', async () => {
  await assert.rejects(planGraph('hi', async () => assert.fail('must not ask')), /sentence/);
  assert.throws(() => readPlan('sorry'), /Nothing was changed/);
  assert.throws(() => readPlan('{"steps":[]}'), /Nothing was changed/);
  assert.throws(() => readPlan('null'), /Nothing was changed/);
});

test('a loop in the answer does not hang the layout', () => {
  const draft = readPlan(JSON.stringify({ steps: [{ id: 'a', type: 'filter', label: 'A' }, { id: 'b', type: 'filter', label: 'B' }], links: [{ from: 'a', to: 'b', input: 'image' }, { from: 'b', to: 'a', input: 'image' }] }));
  assert.equal(draft.nodes.length, 2);
});

test('only models with a key on this computer are offered when there are some', () => {
  const all = buildPlanPrompt('x');
  const some = buildPlanPrompt('x', new Set(['veo-studio']));
  assert.ok(some.length < all.length);
  assert.match(all, /veo-3\.1-fast/);
});
