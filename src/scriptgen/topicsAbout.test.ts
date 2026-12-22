import test from 'node:test';
import assert from 'node:assert/strict';
import { ABOUT_COUNT, aboutPrompt, aboutQuery, askAboutWords, askForTypes, readAbout, readTypes, typesPrompt } from './topicsAbout.ts';
import { TOPIC_SEED_VERSION, addNewBuiltIns, seedTopicTypes, type TopicType } from './topics.ts';

const hits = [{ url: 'https://a.example/1', title: 'Maharana Pratap and Haldighati', snippet: 'A battle of 1576', from: 'GDELT' }, { url: 'https://b.example/2', title: 'Chetak, the horse' }];

test('the words are searched as plain words', () => {
  assert.equal(aboutQuery('  "Maharana   Pratap" & (Mewar) '), 'Maharana Pratap Mewar');
  assert.equal(aboutQuery('   '), '');
});

test('the prompt names the words, the niche and each result, or says there are no results', () => {
  const withHits = aboutPrompt('Maharana Pratap', 'History', hits, ['An old topic'], new Date('2026-12-21T00:00:00Z'));
  assert.match(withHits, /Today is 2026-12-21/);
  assert.match(withHits, /"Maharana Pratap"/);
  assert.match(withHits, /1\. Maharana Pratap and Haldighati/);
  assert.match(withHits, /An old topic/);
  assert.match(aboutPrompt('x', 'History', [], [], new Date()), /no web results/);
});

test('the answer keeps new topics, links a source only when the number is real, and names the type', () => {
  const answer = JSON.stringify({ typeName: ' Mewar Heroes ', topics: [
    { topic: 'The horse who carried a king out of Haldighati', sourceNumber: 2, note: 'loyalty' },
    { topic: 'A boy and the story he heard at the Mewar fort', sourceNumber: 0 },
    { topic: 'The horse who carried a king out of Haldighati', sourceNumber: 1 },
    { topic: 'An old topic', sourceNumber: 1 },
    { topic: 'Out of range', sourceNumber: 9 },
  ] });
  const result = readAbout(answer, hits, ['An old topic'], 'Maharana Pratap');
  assert.equal(result.typeName, 'Mewar Heroes');
  assert.equal(result.pages, 2);
  assert.equal(result.sources, 'GDELT 1', 'the card names the source of each page that has one');
  assert.equal(readAbout(answer, [{ ...hits[0], from: 'Brave Search' }, { ...hits[1], from: 'Brave Search' }], ['An old topic'], 'Maharana Pratap').sources, 'Brave Search 2');
  assert.equal(readAbout(answer, [hits[1]], ['An old topic'], 'Maharana Pratap').sources, '');
  assert.deepEqual(result.topics.map((entry) => [entry.topic, entry.source]), [
    ['The horse who carried a king out of Haldighati', 'https://b.example/2'],
    ['A boy and the story he heard at the Mewar fort', ''],
    ['Out of range', ''],
  ]);
  assert.throws(() => readAbout('not json', hits, [], 'x'), /did not answer/);
  assert.throws(() => readAbout(JSON.stringify({ typeName: 'A', topics: [] }), hits, [], 'x'), /no new topics/);
});

test('the type name falls back to the words, and at most eight topics are kept', () => {
  const topics = Array.from({ length: 12 }, (_, index) => ({ topic: `Topic number ${index}` }));
  const result = readAbout(JSON.stringify({ topics }), [], [], 'Maharana Pratap');
  assert.equal(result.typeName, 'Maharana Pratap');
  assert.equal(result.topics.length, ABOUT_COUNT);
});

test('a failed search is not an error: the model answers on its own', async () => {
  let prompt = '';
  const ask = async (text: string) => { prompt = text; return JSON.stringify({ typeName: 'Heroes', topics: [{ topic: 'A one-sentence film idea', sourceNumber: 0 }] }); };
  const result = await askAboutWords(ask, async () => { throw new Error('GDELT: fetch failed'); }, 'Maharana Pratap', 'History', []);
  assert.equal(result.pages, 0);
  assert.equal(result.searchNote, 'GDELT: fetch failed', 'the card can say why there were no pages');
  const empty = await askAboutWords(ask, async () => ({ ok: true, hits: [] }), 'Maharana Pratap', 'History', []);
  assert.equal(empty.searchNote, 'the search found nothing');
  const refused = await askAboutWords(ask, async () => ({ ok: false, hits: [], error: 'No trend source is ready.' }), 'Maharana Pratap', 'History', []);
  assert.equal(refused.searchNote, 'No trend source is ready.');
  assert.match(prompt, /no web results/);
  const noSearch = await askAboutWords(ask, null, 'Maharana Pratap', 'History', []);
  assert.equal(noSearch.topics.length, 1);
  assert.equal(noSearch.searchNote, '');
  await assert.rejects(() => askAboutWords(ask, null, '   ', 'History', []), /Type some words/);
});

test('more types: new names only, up to three topics each, none without a topic', () => {
  const answer = JSON.stringify({ types: [
    { name: 'Festival Stories', topics: ['One', 'Two', 'Three', 'Four'] },
    { name: 'animal stories', topics: ['Repeat of an existing type'] },
    { name: 'Empty', topics: [] },
    { name: 'Festival Stories', topics: ['Again'] },
  ] });
  const types = readTypes(answer, ['Animal Stories']);
  assert.deepEqual(types, [{ name: 'Festival Stories', topics: ['One', 'Two', 'Three'] }]);
  assert.match(typesPrompt('Cartoon', ['Animal Stories']), /Animal Stories/);
  assert.throws(() => readTypes('{"types": []}', []), /no new types/);
});

test('askForTypes sends the existing types and reads the answer', async () => {
  let prompt = '';
  const types = await askForTypes(async (text) => { prompt = text; return JSON.stringify({ types: [{ name: 'Rainy Day Tales', topics: ['A puddle and a plan'] }] }); }, 'Cartoon', ['Animal Stories']);
  assert.match(prompt, /Animal Stories/);
  assert.equal(types[0].name, 'Rainy Day Tales');
});

test('a list saved before the longer built-in list gets the new types once and keeps what the person changed', () => {
  assert.ok(TOPIC_SEED_VERSION >= 2);
  const seed = seedTopicTypes();
  const old = seed.filter((type) => type.niche === 'Cartoon').slice(0, 6);
  const mine: TopicType[] = [{ ...old[0], name: 'Animal Tales (mine)', topics: ['Only my topic'] }, ...old.slice(1), { id: 'Cartoon:festival', niche: 'Cartoon', name: 'Festival Stories', topics: ['Mine'] }];
  const merged = addNewBuiltIns(mine);
  assert.ok(merged.length > mine.length + 15);
  assert.deepEqual(merged.slice(0, mine.length), mine, 'nothing already there is changed or reordered');
  assert.equal(merged.filter((type) => type.name === 'Festival Stories').length, 1, 'a name the person already has is not added twice');
  assert.equal(addNewBuiltIns(addNewBuiltIns(mine)).length, merged.length, 'a second pass adds nothing');
  assert.equal(addNewBuiltIns(seed), seed, 'the full built-in list is returned as it is');
});
