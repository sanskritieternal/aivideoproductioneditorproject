// Audit WP-38 (F-0475): the name matching of a shot to the Concept cards, run rather than read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alignShotToConcept, refForName } from './conceptMatching.ts';

const card = (id: string, name: string, type = 'character') => ({ id, name, type }) as any;

test('a name that holds another name means its own card', () => {
  const pool = [card('1', 'Raja'), card('2', "Raja's Mother")];
  assert.equal(refForName(pool, 'Raja')?.id, '1');
  assert.equal(refForName(pool, "Raja's Mother")?.id, '2');
  assert.deepEqual(alignShotToConcept({ characters: ["Raja's Mother"] } as any, pool).characters, ["Raja's Mother"]);
});

test('two places that share a word are not guessed between', () => {
  const pool = [card('d', 'Kitchen Day', 'environment'), card('n', 'Kitchen Night', 'environment')];
  assert.equal(refForName(pool, 'Kitchen'), undefined);
  assert.equal(alignShotToConcept({ environment: 'Kitchen Night' } as any, pool).environment, 'Kitchen Night');
});
