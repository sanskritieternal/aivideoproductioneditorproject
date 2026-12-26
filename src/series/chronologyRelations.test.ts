import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasStoryTime, isFlashback, orderWarnings, releaseOrder, storyOrder, storyValue } from './chronology.ts';
import { acceptSuggestion, addRelation, graphLayout, guessKind, relationsAt, removeRelation, suggestFromFacts } from './relations.ts';
import { newEpisode, newMember, newSeason, newSeries } from './series.ts';
import type { Series, StateFact } from './types.ts';

const fact = (id: string, label: string, text: string, storyTime?: string, over: Partial<StateFact> = {}): StateFact => ({ id, subject: { label }, kind: 'status', text, storyTime, ...over });
const after = (facts: StateFact[]) => ({ at: 't', by: 'rules' as const, checked: true, endLooks: [], facts });
const base = (): Series => {
  const s = newSeries('Saga');
  s.seasons = [newSeason(1, [newEpisode({ id: 'e1' }), newEpisode({ id: 'e2' }), newEpisode({ id: 'e3' }), newEpisode({ id: 'e4' })])];
  return s;
};

test('release order and story order: episodes without a story time keep their place', () => {
  const s = base();
  assert.deepEqual(releaseOrder(s).map((item) => item.episodeId), ['e1', 'e2', 'e3', 'e4']);
  assert.equal(hasStoryTime(s), false);
  assert.ok(storyOrder(s).every((item) => !item.moved));
  s.seasons[0].episodes[2].storyTime = { label: 'Ten years before', order: 0 };
  s.seasons[0].episodes[0].storyTime = { label: 'Opening', order: 1.5 };
  assert.equal(hasStoryTime(s), true);
  const order = storyOrder(s);
  assert.deepEqual(order.map((item) => item.episodeId), ['e3', 'e1', 'e2', 'e4']);
  assert.deepEqual(order.filter((item) => item.moved).map((item) => item.episodeId), ['e3', 'e1', 'e2']);
  assert.equal(order[0].storyNumber, 1);
  assert.equal(order[0].releaseNumber, 3);
});

test('equal places keep release order; a story time that is not a number is ignored', () => {
  const s = base();
  s.seasons[0].episodes[3].storyTime = { label: 'x', order: 2 };
  assert.deepEqual(storyOrder(s).map((item) => item.episodeId), ['e1', 'e2', 'e4', 'e3']);
  s.seasons[0].episodes[3].storyTime = { label: 'x', order: Number.NaN };
  assert.deepEqual(storyOrder(s).map((item) => item.episodeId), ['e1', 'e2', 'e3', 'e4']);
  assert.deepEqual(storyOrder(newSeries('Empty', { seasons: [] })), []);
});

test('flashback comes from the parts', () => {
  const s = base();
  s.seasons[0].episodes[1].parts = [{ id: 'p', title: 'Back then', kind: 'chapter', flashback: true }];
  assert.equal(isFlashback(s.seasons[0].episodes[1]), true);
  assert.equal(isFlashback(s.seasons[0].episodes[0]), false);
  assert.deepEqual(releaseOrder(s).map((item) => item.flashback), [false, true, false, false]);
});

test('story value reads the first number', () => {
  assert.equal(storyValue('Year 10'), 10);
  assert.equal(storyValue('1998-03'), 1998);
  assert.equal(storyValue('-3 days'), -3);
  assert.equal(storyValue('2,5 years'), 2.5);
  assert.equal(storyValue('long ago'), null);
  assert.equal(storyValue(undefined), null);
});

test('warns only when two facts of one subject have story times against release order', () => {
  const s = base();
  const eps = s.seasons[0].episodes;
  eps[0].after = after([fact('f1', 'Meera', 'Is a queen', 'Year 20'), fact('x', 'Dev', 'Is young', 'Year 5')]);
  eps[1].after = after([fact('f2', 'Meera', 'Is a girl', 'Year 10'), fact('y', 'Dev', 'Is older', 'Year 6'), fact('n', 'Meera', 'No time')]);
  const warnings = orderWarnings(s);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].subject, 'Meera');
  assert.equal(warnings[0].earlier.factId, 'f1');
  assert.equal(warnings[0].later.episodeNumber, 2);
  assert.match(warnings[0].message, /wrong order/);
});

test('no warning for the same episode, a flashback, equal times, other subjects or a castId subject', () => {
  const s = base();
  const eps = s.seasons[0].episodes;
  eps[0].after = after([fact('a', 'Meera', 'A', 'Year 20'), fact('b', 'Meera', 'B', 'Year 10')]); // same episode
  assert.deepEqual(orderWarnings(s), []);
  eps[1].after = after([fact('c', 'Meera', 'C', 'Year 20')]); // equal to a, later than b
  assert.deepEqual(orderWarnings(s), []);
  eps[2].parts = [{ id: 'p', title: 'Past', kind: 'chapter', flashback: true }];
  eps[2].after = after([fact('d', 'Meera', 'D', 'Year 1')]);
  assert.deepEqual(orderWarnings(s), []);
  eps[3].after = after([{ ...fact('e', 'Queen M.', 'E', 'Year 2'), subject: { castId: 'c1', label: 'Queen M.' } }]);
  eps[1].after = after([{ ...fact('f', 'Meera', 'F', 'Year 30'), subject: { castId: 'c1', label: 'Meera' } }]);
  assert.equal(orderWarnings(s).length, 1); // same castId, different label
});

// ---- relations ---------------------------------------------------------------------------------------------------------------

const cast = (): Series => {
  const s = base();
  const names = ['Meera', 'Dev', 'Kabir'];
  s.cast = names.map((name, at) => ({ ...newMember('character', name), id: `c${at + 1}` }));
  return s;
};

test('relations hold between their episodes and can be added and removed', () => {
  let s = cast();
  s = addRelation(s, { a: 'c1', b: 'c2', kind: 'ally', fromEpisodeId: 'e2', untilEpisodeId: 'e3', id: 'r1' });
  s = addRelation(s, { a: 'c1', b: 'c3', kind: 'enemy', id: 'r2' });
  assert.deepEqual(relationsAt(s, 1).map((r) => r.id), ['r2']);
  assert.deepEqual(relationsAt(s, 2).map((r) => r.id), ['r1', 'r2']);
  assert.deepEqual(relationsAt(s, 3).map((r) => r.id), ['r1', 'r2']);
  assert.deepEqual(relationsAt(s, 4).map((r) => r.id), ['r2']);
  assert.deepEqual(relationsAt(newSeries('x'), 1), []);
  const removed = removeRelation(s, 'r1');
  assert.deepEqual(removed.relations?.map((r) => r.id), ['r2']);
  assert.equal(removeRelation(s, 'nope'), s);
  assert.equal(s.relations?.length, 2); // not mutated
});

test('relation rules: two different cast members, no end before start, no duplicate of the same kind', () => {
  const s = cast();
  assert.throws(() => addRelation(s, { a: 'c1', b: 'c1', kind: 'ally' }), /two different/);
  assert.throws(() => addRelation(s, { a: 'c1', b: 'zz', kind: 'ally' }), /cast/);
  assert.throws(() => addRelation(s, { a: 'c1', b: 'c2', kind: 'ally', fromEpisodeId: 'e3', untilEpisodeId: 'e1' }), /before it starts/);
  const one = addRelation(s, { a: 'c1', b: 'c2', kind: 'ally' });
  assert.equal(addRelation(one, { a: 'c2', b: 'c1', kind: 'ally', fromEpisodeId: 'e2' }), one);
  assert.equal(addRelation(one, { a: 'c1', b: 'c2', kind: 'enemy' }).relations?.length, 2);
  const early = addRelation(s, { a: 'c1', b: 'c2', kind: 'ally', untilEpisodeId: 'e1' });
  assert.equal(addRelation(early, { a: 'c1', b: 'c2', kind: 'ally', fromEpisodeId: 'e3' }).relations?.length, 2); // no overlap
});

test('a deleted episode leaves the end of a relation open', () => {
  let s = cast();
  s = addRelation(s, { a: 'c1', b: 'c2', kind: 'ally', untilEpisodeId: 'e2', id: 'r1' });
  s.seasons[0].episodes = s.seasons[0].episodes.filter((episode) => episode.id !== 'e2');
  assert.equal(relationsAt(s, 3).length, 1);
});

test('suggestions come from relationship facts that name another cast member', () => {
  const s = cast();
  s.seasons[0].episodes[0].after = after([
    { ...fact('f1', 'Meera', 'Meera learns that Dev is her brother.'), kind: 'relationship' },
    { ...fact('f2', 'Meera', 'Meera trusts Kabir.'), kind: 'relationship', ends: true },
    { ...fact('f3', 'Meera', 'Meera met Dev again.'), kind: 'relationship' },
    { ...fact('f4', 'Stranger', 'Stranger knows Dev.'), kind: 'relationship' },
    { ...fact('f5', 'Dev', 'Dev is hurt by Kabir.'), kind: 'injury' },
  ]);
  s.seasons[0].episodes[1].after = after([{ ...fact('f6', 'Kabir', 'Kabir is the rival of Meera.'), kind: 'relationship', subject: { castId: 'c3', label: 'Kabir' } }]);
  const suggestions = suggestFromFacts(s);
  assert.deepEqual(suggestions.map((x) => [x.a, x.b, x.kind, x.fromEpisodeId, x.factId]), [['c1', 'c2', 'family', 'e1', 'f1'], ['c3', 'c1', 'rival', 'e2', 'f6']]);
  const accepted = acceptSuggestion(s, suggestions[0]);
  assert.equal(accepted.relations?.[0].kind, 'family');
  assert.equal(suggestFromFacts(accepted).length, 1); // the pair that is a relation now is not suggested again
});

test('kind guess from words', () => {
  assert.equal(guessKind('they are married'), 'love');
  assert.equal(guessKind('her sister'), 'family');
  assert.equal(guessKind('sworn enemies'), 'enemy');
  assert.equal(guessKind('allies at last'), 'ally');
  assert.equal(guessKind('they talk'), 'other');
});

test('graph layout puts names on a circle, first at the top', () => {
  assert.deepEqual(graphLayout([], 400, 300), []);
  assert.deepEqual(graphLayout(['A'], 400, 300), [{ name: 'A', x: 200, y: 150 }]);
  const four = graphLayout(['A', 'B', 'C', 'D'], 400, 400);
  assert.deepEqual(four.map((p) => [p.x, p.y]), [[200, 48], [352, 200], [200, 352], [48, 200]]);
  for (const point of graphLayout(['A', 'B', 'C', 'D', 'E', 'F', 'G'], 500, 300)) {
    assert.ok(point.x >= 0 && point.x <= 500 && point.y >= 0 && point.y <= 300);
  }
  assert.equal(graphLayout(['A', 'B'], 40, 40)[0].y, 20); // too small for the margin: radius 0, all in the middle
});
