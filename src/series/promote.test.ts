// Plan 108, stage 6: offering new things of an episode project to the series.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReferenceItem, StoryBible } from '../types';
import { createDefaultWorldbuildingState } from '../data/worldbuildingTypes.ts';
import { acceptPromotion, dismissPromotion, findNewThings, lookAgain, promotionId, sortedOffers } from './promote.ts';
import { newMember, newSeries } from './series.ts';

const NOW = '2026-12-26T00:00:00.000Z';
const ref = (over: Partial<ReferenceItem> & Pick<ReferenceItem, 'name' | 'type'>): ReferenceItem => ({ id: `r-${over.name}`, description: '', prompt: '', imageUrl: null, isGenerating: false, ...over });
const bible = (over: Partial<StoryBible> = {}): Pick<StoryBible, 'worldbuilding' | 'seriesEpisode'> => ({ seriesEpisode: { episodeId: 'e1' } as StoryBible['seriesEpisode'], ...over });

const base = () => {
  const meera = { ...newMember('character', 'Meera'), id: 'meera', description: 'Woman of 28', imageUrl: 'data:image/png;base64,AAAA' };
  const series = newSeries('S', { cast: [meera] }, NOW);
  return { series: { ...series, worldbook: { ...series.worldbook, factions: [{ id: 'f1', name: 'The Guild', archetype: '', influence: '', leader: '', color: '#000', agenda: '', beliefs: '', allies: '', rivals: '', notes: '' }] } } };
};

test('findNewThings: references not in the cast, by plain name and kind; the series ones and empty names are skipped', () => {
  const { series } = base();
  const found = findNewThings(series, bible(), [
    ref({ name: '  MEERA ', type: 'character' }),
    ref({ name: 'Raja', type: 'character', description: 'A tall king with a grey beard' }),
    ref({ name: 'Meera', type: 'environment' }),
    ref({ name: 'Brass scales', type: 'product' }),
    ref({ name: 'Cast', type: 'prop', id: 'series-cast-1' }),
    ref({ name: ' ', type: 'prop' }),
  ]);
  assert.deepEqual(found.map((entry) => [entry.kind, entry.name, entry.status, entry.episodeId]), [['character', 'Raja', 'new', 'e1'], ['place', 'Meera', 'new', 'e1'], ['prop', 'Brass scales', 'new', 'e1']]);
  assert.equal(found[0].summary, 'A tall king with a grey beard');
  assert.equal(found[0].id, promotionId('character', 'raja'));
});

test('findNewThings: world entries of the project that are not slice ids and not in the world book', () => {
  const { series } = base();
  const world = {
    ...createDefaultWorldbuildingState(),
    mapRegions: [{ id: 'series-r1', name: 'Old', kind: 'city', summary: '', climate: '', terrain: '', x: 1, y: 2, color: '#000', notes: '', factionIds: [] }, { id: 'r2', name: 'Jaipur', kind: 'city', summary: 'Pink city', climate: '', terrain: '', x: 10, y: 20, color: '#f0a', notes: '', factionIds: [] }],
    factions: [{ ...series.worldbook.factions[0], id: 'x', name: 'the guild' }, { ...series.worldbook.factions[0], id: 'y', name: 'The Thieves', agenda: 'Steal', archetype: 'Gang' }],
    environments: [{ id: 'e', name: 'Cellar', containerType: 'dungeon', biome: '', mood: '', purpose: '', description: 'Dark and wet', hazards: '', resources: '', notes: '' }],
    glossary: [{ id: 'g', term: 'Ladoo', meaning: 'A sweet ball' }],
  } as ReturnType<typeof createDefaultWorldbuildingState>;
  const found = findNewThings(series, bible({ worldbuilding: world }), []);
  assert.deepEqual(found.map((entry) => [entry.kind, entry.name]), [['region', 'Jaipur'], ['faction', 'The Thieves'], ['environment', 'Cellar'], ['glossary', 'Ladoo']]);
  assert.equal(found[1].summary, 'Gang; Steal');
  assert.deepEqual(sortedOffers([found[3], found[0]]).map((entry) => entry.kind), ['region', 'glossary']);
});

test('findNewThings: the same thing twice is one offer; no episode link gives an empty episode id', () => {
  const { series } = base();
  const found = findNewThings(series, { }, [ref({ name: 'Raja', type: 'character' }), ref({ name: 'RAJA', type: 'character', id: 'other' })]);
  assert.equal(found.length, 1);
  assert.equal(found[0].episodeId, '');
});

test('accept: a new character comes in with its picture; an existing one keeps every picture and text and only empty fields are filled', () => {
  const { series } = base();
  const raja = ref({ name: 'Raja', type: 'character', description: 'A king', imageUrl: 'data:image/png;base64,BBBB', prompt: 'king portrait' });
  const [offer] = findNewThings(series, bible(), [raja]);
  const result = acceptPromotion(series, offer, { references: [raja] });
  assert.equal(result.added, 1);
  assert.equal(result.series.cast.length, 2);
  assert.equal(result.series.cast[1].imageUrl, 'data:image/png;base64,BBBB');
  assert.equal(result.series.promotions![0].status, 'accepted');
  assert.equal(series.cast.length, 1, 'the old series object was not changed');
  // the series already has Meera: nothing is replaced
  const other = ref({ name: 'meera', type: 'character', description: 'Someone else entirely', imageUrl: 'data:image/png;base64,ZZZZ', prompt: 'a prompt' });
  const same = acceptPromotion(series, { id: 'p', episodeId: 'e1', kind: 'character', name: 'meera', summary: '', status: 'new' }, { references: [other] });
  assert.equal(same.added, 0);
  assert.equal(same.existed, true);
  assert.equal(same.series.cast[0].description, 'Woman of 28');
  assert.equal(same.series.cast[0].imageUrl, 'data:image/png;base64,AAAA');
  assert.equal(same.series.cast[0].imagePrompt, 'a prompt', 'an empty field is filled');
  assert.equal(same.filled, 1);
});

test('accept without the source makes a bare entry from the name and the summary; a place and a prop use their kinds', () => {
  const { series } = base();
  const place = acceptPromotion(series, { id: 'p1', episodeId: '', kind: 'place', name: 'Cellar', summary: 'Dark and wet', status: 'new' });
  assert.deepEqual([place.series.cast[1].kind, place.series.cast[1].name, place.series.cast[1].description], ['place', 'Cellar', 'Dark and wet']);
  const prop = acceptPromotion(place.series, { id: 'p2', episodeId: '', kind: 'prop', name: 'Brass scales', summary: 'Old', status: 'new' }, { references: [ref({ name: 'brass scales', type: 'product', description: 'Heavy' })] });
  assert.deepEqual([prop.series.cast[2].kind, prop.series.cast[2].description], ['prop', 'Heavy']);
});

test('accept a world entry: a new id, the project values copied, links to other projects dropped; a name the world book has is never overwritten', () => {
  const { series } = base();
  const from = {
    ...createDefaultWorldbuildingState(),
    mapRegions: [{ id: 'r2', name: 'Jaipur', kind: 'city', summary: 'Pink city', climate: 'dry', terrain: 'flat', x: 10, y: 20, color: '#f0a', notes: 'n', factionIds: ['zz'] }],
    factions: [{ id: 'y', name: 'The Thieves', archetype: 'Gang', influence: '', leader: 'Kal', baseRegionId: 'r2', color: '#111', agenda: 'Steal', beliefs: '', allies: '', rivals: '', notes: '' }],
    glossary: [{ id: 'g', term: 'Ladoo', meaning: 'A sweet ball', visualCue: 'orange ball' }],
  } as ReturnType<typeof createDefaultWorldbuildingState>;
  let next = series;
  for (const [kind, name] of [['region', 'Jaipur'], ['faction', 'The Thieves'], ['glossary', 'Ladoo'], ['environment', 'Cellar']] as const) {
    next = acceptPromotion(next, { id: `p-${name}`, episodeId: 'e1', kind, name, summary: 'from the card', status: 'new' }, { worldbuilding: from }).series;
  }
  const region = next.worldbook.mapRegions[0];
  assert.deepEqual([region.name, region.climate, region.x, region.factionIds, region.id.startsWith('series-')], ['Jaipur', 'dry', 10, [], false]);
  assert.equal(next.worldbook.factions.length, 2);
  assert.equal(next.worldbook.factions[1].leader, 'Kal');
  assert.equal(next.worldbook.factions[1].baseRegionId, undefined);
  assert.equal(next.worldbook.glossary[0].visualCue, 'orange ball');
  assert.equal(next.worldbook.environments[0].description, 'from the card', 'with no source entry the card summary is used');
  assert.equal(next.promotions!.length, 4);
  // the world book already has "the guild": no second entry, no overwrite
  const again = acceptPromotion(next, { id: 'p-g', episodeId: '', kind: 'faction', name: 'THE GUILD', summary: 'other words', status: 'new' });
  assert.equal(again.existed, true);
  assert.equal(again.added, 0);
  assert.equal(again.series.worldbook.factions.length, 2);
  assert.equal(again.series.worldbook.factions[0].agenda, '');
});

test('dismiss: remembered by kind and name for every episode; not offered again until lookAgain; accepted things stay accepted', () => {
  const { series } = base();
  const raja = ref({ name: 'Raja', type: 'character' });
  const [offer] = findNewThings(series, bible(), [raja]);
  const dismissed = dismissPromotion(series, offer);
  assert.equal(dismissed.promotions![0].status, 'dismissed');
  assert.deepEqual(findNewThings(dismissed, bible({ seriesEpisode: { episodeId: 'e9' } as StoryBible['seriesEpisode'] }), [raja]), []);
  assert.equal(dismissPromotion(dismissed, offer).promotions!.length, 1, 'dismissing twice keeps one record');
  const accepted = acceptPromotion(dismissed, { ...offer, id: 'other-id', name: 'Brass', kind: 'prop' }).series;
  const cleared = lookAgain(accepted);
  assert.deepEqual(cleared.promotions!.map((entry) => entry.status), ['accepted']);
  assert.equal(findNewThings(cleared, bible(), [raja]).length, 1, 'offered again after "look again"');
  assert.deepEqual(lookAgain(series).promotions, []);
});
