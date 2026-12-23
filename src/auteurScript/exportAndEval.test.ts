import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAuteurScript } from './grammarParser.ts';
import { buildRewritePrompt, countText, newRecipe, readRecipe, recipeFromFile, recipeToFile, rewritePieces, runRecipe, saveRecipe } from './customRecipes.ts';
import { addRun, buildEvalPrompt, compareRuns, expectedCells, makeEvalRun, MAX_EVAL_RUNS, runScore, setCell } from './evalGrid.ts';

const SCRIPT = '[INTENT]\nA keeper alone.\n\n[EXECUTION]\nS1 [CAM 01] Mara climbs. <wind>\n-> She stops. (low strings)\n\nS2 मीरा says (डरी हुई) {वहाँ कोई है!}\n-> She turns. [[on-screen: Later]]';
const parsed = parseAuteurScript(SCRIPT);

test('a recipe gives one piece a beat with only the chosen parts, in the order of the story', () => {
  const pieces = runRecipe(parsed, { ...newRecipe(), parts: ['action', 'camera', 'dialogue'], sections: ['INTENT'] });
  assert.deepEqual(pieces.map((p) => p.title), ['Beat 1', 'Beat 2']);
  assert.equal(pieces[0].text, 'INTENT:\nA keeper alone.\n\nCamera 01\nMara climbs.\nShe stops.');
  assert.equal(pieces[1].text, 'INTENT:\nA keeper alone.\n\nमीरा (डरी हुई): "वहाँ कोई है!"\nShe turns.');
});

test('a recipe by type groups the parts, without labels when they are off', () => {
  const [piece] = runRecipe(parsed, { ...newRecipe(), order: 'type', onePerBeat: false, parts: ['foley', 'music', 'onScreenText'] });
  assert.equal(piece.text, 'SOUND EFFECTS\nS1: Sound: wind\n\nMUSIC\nS1: Music: low strings\n\nTEXT ON SCREEN\nS2: On-screen text: Later');
  assert.equal(runRecipe(parsed, { ...newRecipe(), labels: false, onePerBeat: false, parts: ['dialogue'] })[0].text, '"वहाँ कोई है!"');
});

test('a recipe goes through its file unchanged; a wrong file is refused; unknown values are dropped', () => {
  const recipe = { ...newRecipe(), name: 'मेरी विधि', sections: ['INTENT', '*'], modelId: 'kling', rewrite: 'Shorter' };
  const back = recipeFromFile(recipeToFile(recipe));
  assert.deepEqual({ ...back, id: '' }, { ...recipe, id: '' });
  assert.throws(() => recipeFromFile('{}'), /not an export recipe/);
  assert.throws(() => recipeFromFile('nope'), /not an export recipe/);
  assert.throws(() => recipeFromFile('x'.repeat(30_000)), /too large/);
  const odd = readRecipe({ name: 'x', parts: ['camera', 'evil'], sections: ['<b>'], modelId: 'gpt', order: 'zz' })!;
  assert.deepEqual([odd.parts, odd.sections, odd.modelId, odd.order], [['camera'], [], '', 'story']);
  assert.equal(saveRecipe([recipe], { ...recipe, name: 'New' }).length, 1);
});

test('counts use the words of every script', () => {
  assert.equal(countText('वहाँ कोई है! Go now').words, 5);
  assert.equal(countText('').tokens, 0);
});

test('the rewrite asks once for all pieces, keeps pieces the model left out and refuses an empty answer', async () => {
  const recipe = { ...newRecipe(), modelId: 'veo-3.1', rewrite: 'Rainy' };
  const pieces = runRecipe(parsed, recipe);
  let calls = 0;
  const out = await rewritePieces(pieces, recipe, async (prompt) => { calls += 1; assert.match(prompt, /वहाँ कोई है/); assert.match(prompt, /Rainy/); return '{"pieces":[{"number":1,"text":"New one"}]}'; });
  assert.equal(calls, 1);
  assert.deepEqual(out.pieces.map((p) => p.text), ['New one', pieces[1].text]);
  assert.deepEqual(out.missed, ['Beat 2']);
  await assert.rejects(rewritePieces(pieces, recipe, async () => 'sorry'), /unchanged/);
  await assert.rejects(rewritePieces(pieces, { ...recipe, modelId: '' }, async () => ''), /Choose/);
  assert.notEqual(buildRewritePrompt(pieces, recipe), buildRewritePrompt(pieces, { ...recipe, modelId: 'kling' }));
});

const cells = expectedCells(parsed);
const base = { cells, durationSec: 8, clipName: 'a.mp4', model: 'm' };

test('the grid has a cell only where the script asks for something', () => {
  assert.deepEqual(cells.map((c) => `${c.beat}:${c.track}`), ['1:action', '1:camera', '1:foley', '1:music', '2:action', '2:dialogue', '2:onScreenText']);
  assert.deepEqual(expectedCells(parsed, [2]).map((c) => c.beat), [2, 2, 2]);
  assert.match(buildEvalPrompt(cells, 8), /6\. \[beat 2, Speech\] मीरा \(डरी हुई\): वहाँ कोई है!/);
});

test('an item the model left out is not checked, not missing; times outside the clip are dropped', async () => {
  const run = await makeEvalRun(base, async () => ({ cells: [{ number: 1, status: 'done', atSec: 1, note: 'ok' }, { number: 2, status: 'partly', atSec: 99 }, { number: 3, status: 'missing' }, { number: 4, status: 'great' }] }));
  assert.deepEqual(run.cells.map((c) => c.status), ['done', 'partly', 'missing', 'unchecked', 'unchecked', 'unchecked', 'unchecked']);
  assert.equal(run.cells[1].atSec, undefined);
  assert.equal(runScore(run), 50);
  await assert.rejects(makeEvalRun(base, async () => ({ cells: [] })), /no usable/);
  await assert.rejects(makeEvalRun({ ...base, cells: [] }, async () => ({})), /nothing/);
});

test('two runs compare cell by cell; a changed script line is not compared; a hand correction counts', async () => {
  const one = await makeEvalRun(base, async () => ({ cells: cells.map((_c, i) => ({ number: i + 1, status: i === 0 ? 'done' : 'missing' })) }));
  const two = await makeEvalRun({ ...base, cells: cells.map((c, i) => (i === 6 ? { ...c, wanted: 'Other' } : c)) }, async () => ({ cells: cells.map((_c, i) => ({ number: i + 1, status: i === 0 ? 'partly' : 'done' })) }));
  const diff = compareRuns(one, two);
  assert.deepEqual([diff.better, diff.worse, diff.different], [5, 1, 1]);
  const runs = setCell(addRun(addRun(undefined, one), two), two.id, 1, 'action', 'done');
  assert.equal(runs[0].cells[0].byHand, true);
  assert.equal(compareRuns(runs[1], runs[0]).worse, 0);
  let many: typeof runs = [];
  for (let i = 0; i < 25; i += 1) many = addRun(many, { ...one, id: `r${i}` });
  assert.equal(many.length, MAX_EVAL_RUNS);
  assert.equal(many[0].id, 'r24');
});
