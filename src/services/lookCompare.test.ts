import test from 'node:test';
import assert from 'node:assert/strict';
import { avoidList, comparePrompt, compareProblem, parseLookReading } from './lookCompare.ts';

const look = (id: string) => ({ id, label: id, prompt: `${id} style`, avoid: 'neon, chrome ,' });

test('the scene is the same for every look and only the look changes', () => {
  const [a, b] = ['ink', 'clay'].map((id) => comparePrompt('  A girl  by a river ', look(id)));
  assert.equal(a.replace('ink', 'clay'), b);
  assert.ok(a.startsWith('A girl by a river'));
  assert.deepEqual(avoidList(look('ink')), ['neon', 'chrome']);
});

test('nothing is made without a scene and two to four looks', () => {
  assert.match(compareProblem('short', [look('a'), look('b')])!, /Describe/);
  assert.match(compareProblem('A girl by a river', [look('a')])!, /two/);
  assert.match(compareProblem('A girl by a river', ['a', 'b', 'c', 'd', 'e'].map(look))!, /at most 4/);
  assert.equal(compareProblem('A girl by a river', [look('a'), look('b')]), null);
});

test('a look is read from a fenced answer, and a useless answer is refused', () => {
  const read = parseLookReading('```json\n{"label":"Dusty gouache","prompt":"gouache painting, warm ochre and teal, soft side light","avoid":["neon","gloss"]}\n```');
  assert.deepEqual(read, { label: 'Dusty gouache', prompt: 'gouache painting, warm ochre and teal, soft side light', avoid: 'neon, gloss' });
  assert.equal(parseLookReading('I cannot help with that.'), null);
  assert.equal(parseLookReading('{"label":"x","prompt":"nice"}'), null);
  assert.equal(parseLookReading('{broken'), null);
});
