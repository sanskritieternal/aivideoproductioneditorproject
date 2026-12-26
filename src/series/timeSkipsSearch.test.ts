import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildIndex, foldText, hitEpisode, search } from './search.ts';
import { newEpisode, newMember, newSeason, newSeries } from './series.ts';
import { ageWords, lookWords, positionOf, stageInForce, stageStart, stageTimeline, withStages } from './timeSkips.ts';
import type { Series } from './types.ts';

const base = (): Series => {
  const s = newSeries('Hall');
  s.seasons = [
    newSeason(1, [newEpisode({ id: 'e1', title: 'Gate', script: 'Meera opens the gate.\nShe sees R\u00E9mi.' }), newEpisode({ id: 'e2', title: 'Key', script: 'The key is gold.' })]),
    newSeason(2, [newEpisode({ id: 'e3', title: 'Years later', script: 'Ten years later.' })]),
  ];
  const meera = newMember('character', 'Meera');
  meera.description = 'a young woman';
  meera.looks = [{ id: 'l1', name: 'Everyday' }, { id: 'l2', name: 'Queen', clothes: 'crown' }];
  meera.stages = [
    { id: 's2', fromSeasonId: s.seasons[1].id, age: '40', descriptionAdd: 'grey hair', lookIds: ['l2'], imageUrl: 'older.png' },
    { id: 's1', fromEpisodeId: 'e2', age: 'a worried teen' },
  ];
  s.cast = [meera];
  return s;
};

test('stage start and which stage is in force', () => {
  const s = base();
  const meera = s.cast[0];
  assert.equal(stageStart(s, meera.stages![0]), 3);
  assert.equal(stageStart(s, meera.stages![1]), 2);
  assert.equal(stageStart(s, { id: 'x' }), 1);
  assert.ok(Number.isNaN(stageStart(s, { id: 'x', fromEpisodeId: 'gone' })));
  assert.equal(stageInForce(s, meera, positionOf(s, 'e1')!), null);
  assert.equal(stageInForce(s, meera, positionOf(s, 'e2')!)?.id, 's1');
  assert.equal(stageInForce(s, meera, positionOf(s, 'e3')!)?.id, 's2');
  assert.equal(stageInForce(s, { stages: undefined }, positionOf(s, 'e3')!), null);
  assert.equal(positionOf(s, 'gone'), null);
  // a stage whose start is gone never applies
  assert.equal(stageInForce(s, { stages: [{ id: 'z', fromSeasonId: 'gone' }] }, positionOf(s, 'e3')!), null);
});

test('a later stage that starts together with another one wins; an empty season starts after the last episode', () => {
  const s = base();
  const together = { stages: [{ id: 'a', fromEpisodeId: 'e2', age: '1' }, { id: 'b', fromEpisodeId: 'e2', age: '2' }] };
  assert.equal(stageInForce(s, together, positionOf(s, 'e2')!)?.id, 'b');
  s.seasons.push(newSeason(3, []));
  assert.equal(stageStart(s, { id: 'x', fromSeasonId: s.seasons[2].id }), 4);
});

test('look words add the age and the added words and pick the looks of the stage', () => {
  const s = base();
  const meera = s.cast[0];
  const at1 = lookWords(s, meera, positionOf(s, 'e1')!);
  assert.equal(at1.text, 'a young woman');
  assert.equal(at1.looks.length, 2);
  assert.equal(lookWords(s, meera, positionOf(s, 'e2')!).text, 'a young woman, a worried teen');
  const at3 = lookWords(s, meera, positionOf(s, 'e3')!);
  assert.equal(at3.text, 'a young woman, aged 40, grey hair');
  assert.deepEqual(at3.looks.map((look) => look.id), ['l2']);
  assert.equal(ageWords(' 7 '), 'aged 7');
  assert.equal(ageWords(undefined), '');
});

test('withStages applies the stage for one episode and never changes the series', () => {
  const s = base();
  const before = JSON.stringify(s);
  const cast = withStages(s, 'e3');
  assert.equal(cast[0].description, 'a young woman, aged 40, grey hair');
  assert.equal(cast[0].imageUrl, 'older.png');
  assert.equal(cast[0].looks.length, 1);
  assert.equal(JSON.stringify(s), before);
  assert.equal(withStages(s, 'e1')[0], s.cast[0]);
  assert.equal(withStages(s, 'gone'), s.cast);
  assert.deepEqual(stageTimeline(s, s.cast[0]).map((entry) => [entry.stage.id, entry.start]), [['s1', 2], ['s2', 3]]);
});

// ---- search ------------------------------------------------------------------------------------------------------------------

test('fold: case and Latin accents are ignored, offsets stay, Hindi is kept', () => {
  assert.equal(foldText('R\u00C9MI Caf\u00E9'), 'remi cafe');
  assert.equal(foldText('R\u00C9MI').length, 4);
  assert.equal(foldText('\u0930\u093E\u092E'), '\u0930\u093E\u092E');
});

test('search groups hits by kind and gives episode and line', () => {
  const s = base();
  s.worldbook.mapRegions = [{ id: 'r1', name: 'Great Hall', summary: 'Where Meera rules' } as never];
  s.worldbook.factions = [{ id: 'f1', name: 'The Guard', archetype: 'soldiers of the gate' } as never];
  s.worldbook.glossary = [{ id: 'g1', term: 'Gate-lord', meaning: 'a title' } as never];
  s.seasons[0].episodes[0].parts = [{ id: 'p1', title: 'At the gate', kind: 'chapter' }];
  s.seasons[0].episodes[0].after = { at: 't', by: 'rules', checked: true, endLooks: [], facts: [{ id: 'f', subject: { label: 'Meera' }, kind: 'status', text: 'Stands at the gate' }] };
  const index = buildIndex(s);
  const result = search(index, 'GATE');
  assert.deepEqual(result.groups.map((group) => group.kind), ['script', 'part', 'fact', 'faction', 'glossary']);
  const script = result.groups[0];
  assert.equal(script.hits[0].episodeNumber, 1);
  assert.equal(script.hits[0].offset, 'Meera opens the '.length);
  assert.equal(script.hits[0].line, 1);
  assert.match(script.hits[0].snippet, /opens the gate/);
  const accent = search(index, 'remi');
  assert.equal(accent.groups[0].hits[0].line, 2);
  assert.equal(accent.groups[0].hits[0].episodeId, 'e1');
  assert.equal(hitEpisode(s, accent.groups[0].hits[0])?.number, 1);
  assert.equal(search(index, 'meera').groups.some((group) => group.kind === 'cast'), true);
  assert.equal(search(index, 'great hall').groups[0].kind, 'region');
});

test('search edge cases: short query, no hit, limit per group, three hits per document', () => {
  const s = base();
  s.seasons[0].episodes[0].script = 'ab ab ab ab ab';
  const index = buildIndex(s);
  assert.deepEqual(search(index, 'a').groups, []);
  assert.deepEqual(search(index, '  ').groups, []);
  assert.equal(search(index, 'zzzz').total, 0);
  const result = search(index, 'ab', 2);
  assert.equal(result.groups[0].total, 3);
  assert.equal(result.groups[0].hits.length, 2);
  assert.equal(search(buildIndex(newSeries('Empty')), 'anything').total, 0);
});

test('search is fast for 300 episodes of 2000 words', () => {
  const s = newSeries('Big');
  const filler = Array.from({ length: 2000 }, (_, at) => `word${at % 97}`).join(' ');
  s.seasons = [newSeason(1, Array.from({ length: 300 }, (_, at) => newEpisode({ id: `e${at}`, title: `Ep ${at}`, script: `${filler} needle${at}\n${filler}` })))];
  const index = buildIndex(s);
  const start = performance.now();
  const result = search(index, 'needle299');
  const ms = performance.now() - start;
  assert.equal(result.total, 1);
  assert.equal(result.groups[0].hits[0].episodeNumber, 300);
  assert.ok(ms < 300, `search took ${ms} ms`);
  const common = performance.now();
  assert.ok(search(index, 'word5', 20).total > 300);
  assert.ok(performance.now() - common < 300);
});
