import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ASPECT_RATIOS, NARRATOR_VOICES, PRODUCTION_FORMATS, briefIssues } from './brief.ts';
import { TOPIC_SEED } from './topicSeed.ts';
import {
  BUILT_IN_ADDED_AT, LOW_TOPICS, addTopic, addedAtOf, addedLabel, addType, askForDetails, askForFound, builtInLabel, readDetails, defaultNicheSetup, detailsOf, editTopic, findTopics, isRunningLow, nicheSetupOf, readFound, readIdeas, removeTopic, removeType, renameType, resetNicheTopics, runFromTopic, runsFromTopic,
  searchQueryFor, seedTopicTypes, setTopicDetails, topicState, topicTypesOf, typesForNiche, unusedCount,
} from './topics.ts';
import { lib } from './testRun.ts';
import { nextAction } from './agentRoute.ts';

const seedNiches: string[] = JSON.parse(readFileSync(new URL('./seed/librarySeed.json', import.meta.url), 'utf8')).niches.map((niche: { id: string }) => niche.id);

test('every niche of the Library has types, and every type has at least three topics', () => {
  for (const id of seedNiches) {
    const types = TOPIC_SEED[id];
    assert.ok(types && types.length >= 30, `${id} has at least thirty types`);
    assert.equal(new Set(types.map(([name]) => name.toLowerCase())).size, types.length, `${id} has no type name twice`);
    for (const [name, topics] of types) assert.ok(topics.length >= 3, `${id} / ${name} has at least three topics`);
  }
  for (const id of Object.keys(TOPIC_SEED)) assert.ok(seedNiches.includes(id), `${id} is a niche of the Library`);
});

test('no topic is written twice inside a niche, and every type id is unique', () => {
  const list = seedTopicTypes();
  assert.equal(new Set(list.map((type) => type.id)).size, list.length);
  for (const id of seedNiches) {
    const topics = typesForNiche(list, id).flatMap((type) => type.topics.map((topic) => topic.toLowerCase()));
    assert.equal(new Set(topics).size, topics.length, id);
  }
});

test('the Cartoon types are the ones the owner named', () => {
  const names = typesForNiche(seedTopicTypes(), 'Cartoon').map((type) => type.name);
  for (const name of ['Adventure & Fantasy', 'Animal Stories', 'Funny & Comedy', 'Moral & Life Lesson', 'Magical & Educational', 'Mystery & Treasure', 'Space Adventures']) assert.ok(names.includes(name), name);
});

test('the saved list wins over the built-in one', () => {
  assert.equal(topicTypesOf({}).length, seedTopicTypes().length);
  assert.deepEqual(topicTypesOf({ topicTypes: [] }), []);
});

test('find topics by niche, type and words', () => {
  const list = seedTopicTypes();
  const cartoon = findTopics(list, { niche: 'Cartoon' });
  assert.ok(cartoon.length >= 28);
  assert.ok(cartoon.every((row) => row.niche === 'Cartoon'));
  const animals = findTopics(list, { niche: 'Cartoon', typeId: 'Cartoon:animal-stories' });
  assert.ok(animals.length >= 3 && animals.every((row) => row.type === 'Animal Stories'));
  assert.ok(findTopics(list, { niche: 'Cartoon', query: 'hedgehog' }).length >= 1);
  assert.equal(findTopics(list, { niche: 'Cartoon', query: 'zzzz-no-such-word' }).length, 0);
  assert.ok(findTopics(list, { niche: 'all', query: 'tiger' }).some((row) => row.niche === 'Nature_Earth_Environment'));
});

test('add, rename, edit and remove types and topics', () => {
  let list = seedTopicTypes();
  list = addType(list, 'Cartoon', 'Bedtime Lullabies of Mine');
  const type = typesForNiche(list, 'Cartoon').find((entry) => entry.name === 'Bedtime Lullabies of Mine')!;
  assert.deepEqual(type.topics, []);
  assert.equal(addType(list, 'Cartoon', 'festival stories'), list, 'a type with the same name is not added twice');
  list = addTopic(list, type.id, 'A lantern parade through the paper town');
  list = addTopic(list, type.id, 'A lantern parade through the paper town');
  assert.equal(list.find((entry) => entry.id === type.id)!.topics.length, 1);
  list = editTopic(list, type.id, 'A lantern parade through the paper town', 'A kite parade through the paper town');
  assert.deepEqual(list.find((entry) => entry.id === type.id)!.topics, ['A kite parade through the paper town']);
  list = renameType(list, type.id, 'Festival Fun');
  assert.equal(list.find((entry) => entry.id === type.id)!.name, 'Festival Fun');
  list = removeTopic(list, type.id, 'A kite parade through the paper town');
  assert.deepEqual(list.find((entry) => entry.id === type.id)!.topics, []);
  list = removeType(list, type.id);
  assert.ok(!list.some((entry) => entry.id === type.id));
  assert.equal(addTopic(seedTopicTypes(), 'Cartoon:animal-stories', '   ').length, seedTopicTypes().length);
});

test('reset brings one niche back and leaves the others as they are', () => {
  let list = addType(seedTopicTypes(), 'Cartoon', 'Mine');
  list = addType(list, 'Horror', 'Mine too');
  list = resetNicheTopics(list, 'Cartoon');
  assert.ok(!typesForNiche(list, 'Cartoon').some((type) => type.name === 'Mine'));
  assert.ok(typesForNiche(list, 'Horror').some((type) => type.name === 'Mine too'));
  assert.equal(typesForNiche(list, 'Cartoon').length, TOPIC_SEED.Cartoon.length);
});

test('every niche has a default setup made of values the brief accepts', () => {
  for (const id of [...seedNiches, 'General', 'My own niche']) {
    const setup = defaultNicheSetup(id);
    assert.ok(PRODUCTION_FORMATS.includes(setup.productionFormat), `${id} format ${setup.productionFormat}`);
    assert.ok(ASPECT_RATIOS.includes(setup.aspectRatio), id);
    assert.ok(NARRATOR_VOICES.includes(setup.narratorVoice), id);
    assert.ok(['none', 'key terms', 'full quotes'].includes(setup.onScreenText), id);
    assert.ok(['one narrator', 'narrator plus speaking characters', 'characters only'].includes(setup.narratorSetup), id);
    assert.ok(Number(setup.lengthSeconds) > 0 && Number(setup.secondsPerShot) > 0, id);
    assert.ok(setup.tone.trim() && setup.audience.trim(), id);
  }
  assert.equal(defaultNicheSetup('Cartoon').researchMode, 'none');
  assert.equal(defaultNicheSetup('History_Archaeology').researchMode, 'full');
  assert.equal(defaultNicheSetup('Meditation').researchMode, 'light');
  assert.equal(defaultNicheSetup('Cartoon').productionFormat, 'animated-series');
});

test('a saved setup changes only what it names', () => {
  const setup = nicheSetupOf({ nicheSetups: { Cartoon: { lengthSeconds: '90' } } }, 'Cartoon');
  assert.equal(setup.lengthSeconds, '90');
  assert.equal(setup.productionFormat, 'animated-series');
});

test('starting from a topic fills the brief from the setup and keeps the topic type', () => {
  const run = runFromTopic('A shy hedgehog learns to host the party', 'Animal Stories', 'Sanatan', { ...defaultNicheSetup('Cartoon'), lengthSeconds: '150' }, { rules: 'follow', researchMode: 'none', approvalMode: 'run-all' }, lib);
  assert.equal(run.brief.topic, 'A shy hedgehog learns to host the party');
  assert.equal(run.brief.lengthSeconds, '150');
  assert.equal(run.brief.productionFormat, 'animated-series');
  assert.equal(run.brief.narratorSetup, 'narrator plus speaking characters');
  assert.equal(run.approvalMode, 'run-all');
  assert.equal(run.brief.approvalMode, 'run-all');
  assert.equal(run.researchMode, 'none');
  assert.equal(run.topicType, 'Animal Stories');
  assert.ok(run.defaulted.includes('tone'));
  assert.equal(run.rules, undefined);
  assert.deepEqual(run.approved, []);
  const errors = briefIssues(run.brief, { niches: lib.niches, structures: lib.structures, frameRules: lib.frameRules, extras: [] }).filter((issue) => issue.level === 'error');
  assert.ok(errors.every((issue) => ['promise', 'visualStyle'].includes(issue.field ?? '')), 'only the promise and the look are left for the model');
});

test('skipping the niche rules sets the run to no rules', () => {
  const run = runFromTopic('A topic', 'Type', 'Sanatan', defaultNicheSetup('Sanatan'), { rules: 'skip', researchMode: 'full', approvalMode: 'step-by-step' }, lib);
  assert.equal(run.rules?.mode, 'none');
  assert.equal(run.researchMode, 'full');
  assert.equal(run.approvalMode, 'step-by-step');
});

test('ideas from the model: new topics only, readable errors', () => {
  const answer = JSON.stringify({ topics: ['A new idea one', 'a NEW idea one', 'Existing topic', '', 'A new idea two'] });
  assert.deepEqual(readIdeas(answer, ['Existing topic']), ['A new idea one', 'A new idea two']);
  assert.deepEqual(readIdeas('```json\n{"topics":["Fenced idea"]}\n```', []), ['Fenced idea']);
  assert.throws(() => readIdeas('not json', []), /did not answer with topics/);
  assert.throws(() => readIdeas(JSON.stringify({ topics: ['Existing topic'] }), ['existing topic']), /no new topics/);
});

const options = { rules: 'follow' as const, researchMode: 'none' as const, approvalMode: 'run-all' as const };
const cartoonSetup = defaultNicheSetup('Cartoon');

test('details are kept with a topic, follow it when it is edited and go when it is removed', () => {
  let list = seedTopicTypes();
  const topic = 'A shy hedgehog learns to host the forest party';
  list = setTopicDetails(list, 'Cartoon:animal-stories', topic, { moral: 'Being shy is fine', episodes: 3, cast: 2, length: 'short', audience: '  ' });
  assert.deepEqual(detailsOf(list, 'Cartoon:animal-stories', topic), { moral: 'Being shy is fine', episodes: 3, cast: 2, length: 'short' });
  list = editTopic(list, 'Cartoon:animal-stories', topic, 'A shy hedgehog hosts the party');
  assert.equal(detailsOf(list, 'Cartoon:animal-stories', 'A shy hedgehog hosts the party').episodes, 3);
  assert.deepEqual(detailsOf(list, 'Cartoon:animal-stories', topic), {});
  list = removeTopic(list, 'Cartoon:animal-stories', 'A shy hedgehog hosts the party');
  assert.deepEqual(detailsOf(list, 'Cartoon:animal-stories', 'A shy hedgehog hosts the party'), {});
  // empty details are not kept, a standard length and one episode are the defaults
  list = setTopicDetails(seedTopicTypes(), 'Cartoon:animal-stories', topic, { length: 'standard', episodes: 1, cast: 0 });
  assert.equal(list.find((type) => type.id === 'Cartoon:animal-stories')!.details, undefined);
});

test('a topic is unused, in progress or done by the runs started from it', () => {
  const run = (topicText: string, imported: boolean) => ({ ...runFromTopic(topicText, 'T', 'Sanatan', cartoonSetup, options, lib), projectImport: imported ? { at: '', projectName: 'p', shots: 1, scenes: 1, references: 0, scriptWords: 1 } : null });
  assert.equal(topicState('A topic', undefined, []).state, 'unused');
  assert.equal(topicState('A topic', undefined, [run('Another', true)]).state, 'unused');
  assert.equal(topicState('A topic', undefined, [run('A topic', false)]).state, 'progress');
  assert.equal(topicState('A topic', undefined, [run('A topic', true)]).state, 'done');
  // a series is done only when every episode is imported
  const series = { episodes: 3 };
  assert.equal(topicState('A topic', series, [run('A topic', true), run('A topic', true), run('A topic', false)]).state, 'progress');
  assert.equal(topicState('A topic', series, [run('A topic', true), run('A topic', true), run('A topic', true)]).state, 'done');
});

test('a type with fewer than three unused topics is running low, and used topics do not count', () => {
  const list = seedTopicTypes();
  const type = list.find((entry) => entry.id === 'Cartoon:animal-stories')!;
  assert.equal(unusedCount(type, []), type.topics.length);
  assert.equal(isRunningLow(type, []), false);
  const used = type.topics.slice(0, type.topics.length - (LOW_TOPICS - 1)).map((topic) => runFromTopic(topic, type.name, 'Sanatan', cartoonSetup, options, lib));
  assert.equal(unusedCount(type, used), LOW_TOPICS - 1);
  assert.equal(isRunningLow(type, used), true);
});

test('details go into the brief: audience, length, moral, cast, must include and must avoid', () => {
  const run = runFromTopic('A topic', 'T', 'Sanatan', cartoonSetup, options, lib, new Date(), { audience: 'Toddlers', length: 'short', moral: 'Share', cast: 1, mustInclude: 'a lantern', mustAvoid: 'noise' });
  assert.equal(run.brief.audience, 'Toddlers');
  assert.equal(run.brief.lengthSeconds, '60');
  assert.equal(run.brief.promise, 'Viewers take away this lesson: Share');
  assert.equal(run.brief.mustInclude, '1 main character. a lantern');
  assert.equal(run.brief.mustAvoid, 'noise');
  assert.ok(!run.defaulted.includes('audience') && !run.defaulted.includes('lengthSeconds'));
  assert.equal(run.topicText, 'A topic');
  assert.equal(runFromTopic('A topic', 'T', 'Sanatan', cartoonSetup, options, lib, new Date(), { length: 'long' }).brief.lengthSeconds, '1200');
});

test('a series makes one run for each episode, in order, each naming its place', () => {
  const runs = runsFromTopic('A topic', 'T', 'Sanatan', cartoonSetup, options, lib, { episodes: 3, cast: 2 });
  assert.equal(runs.length, 3);
  assert.equal(new Set(runs.map((run) => run.id)).size, 3);
  assert.deepEqual(runs.map((run) => run.topic), ['A topic (Episode 1 of 3)', 'A topic (Episode 2 of 3)', 'A topic (Episode 3 of 3)']);
  assert.ok(runs.every((run) => run.topicText === 'A topic'));
  assert.match(runs[0].brief.mustInclude, /Episode 1 of 3/);
  assert.match(runs[2].brief.mustInclude, /the last one ends the story/);
  assert.equal(runsFromTopic('A topic', 'T', 'Sanatan', cartoonSetup, options, lib, { episodes: 99 }).length, 12);
  assert.equal(runsFromTopic('A topic', 'T', 'Sanatan', cartoonSetup, options, lib).length, 1);
});

const hits = [{ url: 'https://news.example.org/a', title: 'Kids love paper lanterns', snippet: 'A craft trend' }, { url: 'https://events.example.org/b', title: 'Lantern festival in March' }];

test('trending and upcoming topics must point to one of the search results', () => {
  const answer = JSON.stringify({ topics: [{ topic: 'A paper lantern parade', sourceNumber: 1, note: 'Lanterns are trending' }, { topic: 'No source given' }, { topic: 'Made-up source', sourceNumber: 9 }, { topic: 'Existing', sourceNumber: 2 }] });
  const found = readFound(answer, hits, ['Existing']);
  assert.deepEqual(found, [{ topic: 'A paper lantern parade', source: 'https://news.example.org/a', note: 'Lanterns are trending' }]);
  assert.throws(() => readFound(JSON.stringify({ topics: [{ topic: 'x' }] }), hits, []), /no new topics that point to a page/);
  assert.throws(() => readFound('nope', hits, []), /did not answer/);
});

test('finding topics searches first, then asks the model with the results', async () => {
  const searches: Array<[string, string]> = [];
  const prompts: string[] = [];
  const found = await askForFound(
    async (prompt) => { prompts.push(prompt); return JSON.stringify({ topics: [{ topic: 'A lantern festival story', sourceNumber: 2, note: 'In March' }] }); },
    async (query, kind) => { searches.push([query, kind]); return { ok: true, hits }; },
    'Cartoon', 'Adventure & Fantasy', 'upcoming', [], new Date('2026-12-21T00:00:00Z'),
  );
  assert.equal(found[0].source, 'https://events.example.org/b');
  assert.deepEqual(searches[0], ['Adventure Fantasy Cartoon', 'upcoming']);
  assert.match(prompts[0], /1\. Kids love paper lanterns/);
  assert.match(prompts[0], /Do not invent dates/);
  assert.equal(searchQueryFor('Cartoon', 'Funny & "Comedy"'), 'Funny Comedy Cartoon');
  await assert.rejects(() => askForFound(async () => '', async () => ({ ok: false, hits: [], error: 'No key' }), 'C', 'T', 'trending', []), /No key/);
  await assert.rejects(() => askForFound(async () => '', async () => ({ ok: true, hits: [] }), 'C', 'T', 'trending', []), /found nothing/);
});

test('Run all does not ask the model again for an optional brief box it left empty', () => {
  const run = runFromTopic('A topic', 'T', 'Sanatan', cartoonSetup, options, lib);
  // The model has answered: every default is replaced and the required boxes are written; the optional sources box stays empty.
  const answered = { ...run, defaulted: [], brief: { ...run.brief, promise: 'p', audience: 'a', visualStyle: 'look', tone: 'warm', preferredSources: '', mustInclude: '', mustAvoid: '' } };
  assert.equal(nextAction(answered).action, 'approve');
  // A required box still empty asks for the model.
  assert.equal(nextAction({ ...answered, brief: { ...answered.brief, promise: '' } }).action, 'draft');
  // A box still a default asks for the model.
  assert.equal(nextAction({ ...answered, defaulted: ['tone'] }).action, 'draft');
});

test('a topic you add notes the day it was added, and keeps it when edited', () => {
  const when = new Date('2026-12-22T10:30:00.000Z');
  let list = addTopic(seedTopicTypes(), 'Cartoon:animal-stories', 'A shy hedgehog hosts the party', undefined, when);
  assert.equal(detailsOf(list, 'Cartoon:animal-stories', 'A shy hedgehog hosts the party').addedAt, when.toISOString());
  list = editTopic(list, 'Cartoon:animal-stories', 'A shy hedgehog hosts the party', 'A shy hedgehog hosts the big party');
  assert.equal(detailsOf(list, 'Cartoon:animal-stories', 'A shy hedgehog hosts the big party').addedAt, when.toISOString());
  // a topic that came with the app has no date, an added date given by the caller is kept
  assert.equal(findTopics(seedTopicTypes(), {})[0].details.addedAt, undefined);
  const given = addTopic(seedTopicTypes(), 'Cartoon:animal-stories', 'An owl learns to share', { kind: 'idea', addedAt: '2026-01-05T08:00:00.000Z' }, when);
  assert.equal(detailsOf(given, 'Cartoon:animal-stories', 'An owl learns to share').addedAt, '2026-01-05T08:00:00.000Z');
  // an unreadable date is not kept
  assert.equal(detailsOf(setTopicDetails(list, 'Cartoon:animal-stories', 'A shy hedgehog hosts the big party', { addedAt: 'soon' }), 'Cartoon:animal-stories', 'A shy hedgehog hosts the big party').addedAt, undefined);
  assert.equal(addedLabel(undefined), '');
  assert.equal(addedLabel('soon'), '');
  assert.match(addedLabel(when.toISOString(), 'en-GB'), /22 Dec 2026/);
});

test('the date column: a topic you add shows date and time, a built-in topic shows the release date', () => {
  const when = new Date('2026-12-22T15:40:00.000Z');
  assert.match(addedLabel(when.toISOString(), 'en-GB'), /22 Dec 2026/);
  assert.match(addedLabel(when.toISOString(), 'en-GB'), /\d{1,2}:\d{2}/);
  assert.match(builtInLabel('en-GB'), /22 Dec 2026/);
  assert.equal(addedAtOf(undefined), BUILT_IN_ADDED_AT);
  assert.equal(addedAtOf({ addedAt: 'soon' }), BUILT_IN_ADDED_AT);
  assert.equal(addedAtOf({ addedAt: when.toISOString() }), when.toISOString());
  // sorted newest first, an added topic is above every built-in one
  assert.ok(addedAtOf({ addedAt: when.toISOString() }).localeCompare(addedAtOf({})) > 0);
});

test('a custom length keeps its seconds, and a bad one is dropped', () => {
  const type = 'Cartoon:animal-stories';
  const topic = seedTopicTypes().find((entry) => entry.id === type)!.topics[0];
  const set = (details: object) => detailsOf(setTopicDetails(seedTopicTypes(), type, topic, details), type, topic);
  assert.deepEqual([set({ length: 'custom', lengthSeconds: 95 }).length, set({ length: 'custom', lengthSeconds: 95 }).lengthSeconds], ['custom', 95]);
  assert.equal(set({ length: 'custom', lengthSeconds: 5 }).length, undefined);
  assert.equal(set({ length: 'custom' }).length, undefined);
  assert.equal(set({ length: 'custom', lengthSeconds: 99999 }).lengthSeconds, 3600);
  assert.equal(set({ length: 'short', lengthSeconds: 95 }).lengthSeconds, undefined);
  const run = runFromTopic(topic, 'Animal stories', 'Cartoon', nicheSetupOf({}, 'Cartoon'), { rules: 'follow', researchMode: 'light', approvalMode: 'run-all' }, lib, new Date('2026-12-22T10:00:00.000Z'), { length: 'custom', lengthSeconds: 95 });
  assert.equal(run.brief.lengthSeconds, '95');
});

test('the main characters go into the brief, and the count follows the list', () => {
  const type = 'Cartoon:animal-stories';
  const topic = seedTopicTypes().find((entry) => entry.id === type)!.topics[0];
  const kept = detailsOf(setTopicDetails(seedTopicTypes(), type, topic, { characters: ['  Pip,   a shy hedgehog ', '', 'Moss, a kind owl'] }), type, topic);
  assert.deepEqual(kept.characters, ['Pip, a shy hedgehog', 'Moss, a kind owl']);
  const run = runFromTopic(topic, 'Animal stories', 'Cartoon', nicheSetupOf({}, 'Cartoon'), { rules: 'follow', researchMode: 'light', approvalMode: 'run-all' }, lib, new Date('2026-12-22T10:00:00.000Z'), kept);
  assert.match(run.brief.mustInclude, /2 main characters: Pip, a shy hedgehog; Moss, a kind owl\./);
});

test('details proposed by the model are read safely ', async () => {
  const asked: string[] = [];
  const found = await askForDetails(async (prompt) => { asked.push(prompt); return '{"characters":["Pip, a hedgehog","","Moss, an owl"],"moral":"Share.","mustInclude":"a lantern","mustAvoid":"","episodes":40}'; }, 'Cartoon', 'Animal stories', 'A shy hedgehog hosts the party', defaultNicheSetup('Cartoon'));
  assert.deepEqual(found.characters, ['Pip, a hedgehog', 'Moss, an owl']);
  assert.equal(found.moral, 'Share.');
  assert.equal(found.episodes, 12);
  assert.match(asked[0], /A shy hedgehog hosts the party/);
  assert.equal(readDetails('{"moral":5}').episodes, 1);
  assert.deepEqual(readDetails('{}').characters, []);
  assert.throws(() => readDetails('not json'), /did not answer/);
});
