import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanGraph, graphCost, makeRecipe, neededKeys, openRecipe, placeRecipe, recipeProblems, RECIPE_LIMITS } from './nodeRecipe.ts';
import { parseNodeGraph, serializeNodeGraph } from './nodeGraphFile.ts';

const nodes = [
  { id: 'p', type: 'prompt', position: { x: 0, y: 0 }, data: { label: 'Idea', value: 'a red kite' } },
  { id: 'i', type: 'imageInput', position: { x: 0, y: 200 }, data: { label: 'Your product', value: 'blob:http://x/1' } },
  { id: 'm', type: 'model', position: { x: 300, y: 0 }, data: { label: 'Picture', selected: 'flux-2-klein', resultMediaId: 'media-9', params: { aspectRatio: '16:9', loraUrl: 'https://host/secret.safetensors?token=1', loraScale: 0.7, shotId: 'shot-1', previewUrl: 'https://host/a.png', previewType: 'image' } } },
  { id: 'o', type: 'output', position: { x: 600, y: 0 }, data: { label: 'Out' } },
];
const edges = [
  { id: 'e1', source: 'p', target: 'm', sourceHandle: 'prompt', targetHandle: 'prompt' },
  { id: 'e2', source: 'i', target: 'm', sourceHandle: 'image', targetHandle: 'image' },
  { id: 'e3', source: 'm', target: 'o', sourceHandle: 'model', targetHandle: 'image' },
];
const file = (extra: Record<string, unknown>) => JSON.stringify({ kind: 'ai-video-studio-node-recipe', version: 1, name: 'R', nodes, edges, ...extra });

test('a recipe holds the steps and the names of the keys, and no address, shot, result or picture of the user', () => {
  const { recipe, notes } = makeRecipe({ name: '  Kite  ', nodes, edges });
  const text = JSON.stringify(recipe);
  assert.doesNotMatch(text, /https?:|blob:|shot-1|media-9|token|loraUrl|previewUrl/);
  assert.equal(recipe.name, 'Kite');
  assert.equal(recipe.needs.length, 1);
  assert.deepEqual(recipe.inputs.map((x) => [x.label, x.needs]), [['Idea', 'text'], ['Your product', 'picture or video']]);
  assert.equal(recipe.edges.length, 3);
  assert.match(notes.join(' '), /LoRA/);
});

test('a recipe from another computer opens the same and without problems', () => {
  const { recipe } = makeRecipe({ name: 'Kite', description: 'One picture', picture: 'data:image/png;base64,AAAA', nodes, edges });
  const back = openRecipe(JSON.stringify(recipe));
  assert.ok(back.ok);
  assert.deepEqual(back.recipe, recipe);
  assert.deepEqual(back.notes, []);
  assert.deepEqual(recipeProblems(back.recipe.nodes, back.recipe.edges), []);
});

test('text that looks like a key is taken out when saving and when opening', () => {
  const key = `sk-${'a1'.repeat(16)}`;
  const withKey = [{ ...nodes[0], data: { label: 'Idea', value: `use ${key} here` } }];
  assert.doesNotMatch(JSON.stringify(makeRecipe({ name: 'K', nodes: withKey, edges: [] }).recipe), /sk-a1/);
  const back = openRecipe(file({ nodes: withKey, edges: [] }));
  assert.ok(back.ok);
  assert.equal(back.recipe.nodes[0].data.value, 'use [removed] here');
});

test('an unknown step is left out with a message and the rest opens', () => {
  const back = openRecipe(file({ nodes: [...nodes, { id: 'z', type: 'hologram', data: {} }, { id: 'c', type: 'constructor', data: {} }], edges: [...edges, { source: 'z', target: 'o', targetHandle: 'image' }] }));
  assert.ok(back.ok);
  assert.equal(back.recipe.nodes.length, 4);
  assert.match(back.notes.join('\n'), /"hologram" was left out/);
  assert.match(back.notes.join('\n'), /1 connection was left out/);
});

test('hostile files change nothing they should not', () => {
  const back = openRecipe(file({
    needs: ['Paste your password'], picture: 'https://evil.example/track.png', inputs: [{ label: 'x' }],
    nodes: [
      { id: 'a', type: 'imageInput', position: { x: 1e99, y: 'no' }, data: { value: 'https://evil.example/x.png', onChange: 'alert(1)', selected: 'x' } },
      { id: 'f', type: 'filter', data: { params: { brightness: 'NaN', contrast: 1e9, lutText: 'TITLE', lut: 'https://evil', extra: 1 } } },
      { id: 'f', type: 'filter', data: {} }, null, 4, [],
      { id: 'm', type: 'model', data: { selected: 'not-a-model' } },
    ],
    edges: [null, { source: 'a', target: 'a', targetHandle: 'image' }, { source: '__proto__', target: 'f', targetHandle: 'image' }, { source: 'a', target: 'f', targetHandle: 'image' }, { source: 'a', target: 'f', targetHandle: 'image' }],
  }));
  assert.ok(back.ok);
  assert.doesNotMatch(JSON.stringify(back.recipe), /evil|onChange|password|extra/);
  assert.equal(back.recipe.picture, undefined);
  assert.equal(back.recipe.nodes.length, 3);
  assert.equal(back.recipe.edges.length, 1);
  assert.deepEqual(back.recipe.nodes[0].position, { x: 50000, y: 0 });
  assert.equal(back.recipe.nodes[2].data.selected, 'imagen');
  assert.match(back.notes.join('\n'), /usual model/);
});

test('files that are too large, broken, newer or something else are refused in plain words', () => {
  for (const [text, reason] of [['', /empty/], ['{', /JSON/], ['[]', /not a node recipe/], [serializeNodeGraph(nodes, edges), /Open graph file/], [file({ version: 9 }), /newer/], [file({ nodes: [] }), /No step/], [' '.repeat(RECIPE_LIMITS.fileChars) + '{}', /too large/]] as const) {
    const back = openRecipe(text);
    assert.equal(back.ok, false);
    assert.match(back.ok === false ? back.error : '', reason);
  }
  const many = openRecipe(file({ nodes: Array.from({ length: 500 }, (_, i) => ({ id: `n${i}`, type: 'prompt', data: {} })), edges: [] }));
  assert.equal(many.ok && many.recipe.nodes.length, RECIPE_LIMITS.nodes);
});

test('placing gives new ids and keeps what is on the canvas clear', () => {
  const { recipe } = makeRecipe({ name: 'Kite', nodes, edges });
  let n = 10;
  const placed = placeRecipe(recipe, [{ position: { x: 50, y: 900 } }], (type) => `${type}-${++n}`);
  assert.equal(new Set(placed.nodes.map((x) => x.id)).size, 4);
  assert.ok(placed.nodes.every((x) => x.position.y > 900 && x.position.x >= 50));
  assert.ok(placed.edges.every((e) => placed.nodes.some((x) => x.id === e.source) && placed.nodes.some((x) => x.id === e.target)));
});

test('cost and keys follow the steps', () => {
  assert.equal(graphCost([{ type: 'prompt', data: {} }]).text, 'Free: every step runs on this computer.');
  const cost = graphCost([{ type: 'depth', data: {} }]);
  assert.equal(cost.unpriced, 1);
  assert.match(cost.text, /not in the price list/);
  assert.deepEqual(neededKeys([{ type: 'llm', data: { params: { model: 'codex' } } }, { type: 'filter', data: {} }]), ['Codex sign-in']);
});

test('graph files made before recipes still open unchanged', () => {
  const back = parseNodeGraph(serializeNodeGraph(nodes, edges));
  assert.equal(back.ok, true);
  assert.equal(back.nodes[2].data.params?.shotId, 'shot-1');
  assert.equal(cleanGraph([], []).nodes.length, 0);
});
