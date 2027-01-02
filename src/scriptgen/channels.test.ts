import assert from 'node:assert/strict';
import test from 'node:test';
import { CAPTION_STYLES } from '../captionStyles/captionStyles.ts';
import { lockVoice } from '../services/characterVoice.ts';
import { narratorFromProfile } from '../services/narratorVoice.ts';
import { reelFromChannel } from '../reel/reelChannel.ts';
import { makeBackup, restoreBackup } from './backup.ts';
import {
  CHANNEL_BRIEF_KEYS, CHANNEL_STARTS, applyChannelToProject, applyChannelToRun, channelForIdeas, channelFromStart, channelProblems, channelSetup, channelTypes, channelsOf, characterLines, emptyChannel, hideTopic,
  languageCode, markTopicUsed, nextTopics, normaliseChannel, putChannel, removeChannel, saveChannels, type Channel,
} from './channels.ts';
import { mergeAiYoutube, youtubeHasText, youtubeOf } from './extras.ts';
import { createMemoryBackend, createScriptGenStore } from './store.ts';
import { ideasPrompt, nicheSetupOf, runsFromTopic, topicTypesOf } from './topics.ts';
import { EMPTY_SETTINGS } from './types.ts';

const NOW = '2026-12-23T10:00:00.000Z';
const channel = (over: Partial<Channel> = {}): Channel => ({ ...emptyChannel('c1', 'Little Tales', 'Cartoon', NOW), ...over });
const types = [
  { id: 'Cartoon:a', niche: 'Cartoon', name: 'A', topics: ['a1', 'a2', 'a3'] },
  { id: 'Cartoon:b', niche: 'Cartoon', name: 'B', topics: ['b1', 'b2'] },
  { id: 'Other:c', niche: 'Other', name: 'C', topics: ['c1'] },
];
const style = { id: 'VS-10', name: '2D Storybook', line: 'soft storybook art' } as never;
const library = { niches: [], structures: [], styles: [style], frameRules: EMPTY_SETTINGS().frameRules };
const choices = { rules: 'default', researchMode: 'none', approvalMode: 'run-all' } as never;
const runFor = (c: Channel, details = {}) => applyChannelToRun(runsFromTopic('A fox shares', 'A', 'Cartoon', channelSetup(nicheSetupOf(EMPTY_SETTINGS(), 'Cartoon'), c), choices, library, details)[0], c, library);

test('a saved channel is made safe: bad choices go, good ones stay', () => {
  assert.equal(normaliseChannel(null), null);
  assert.equal(normaliseChannel({ id: 'x' }), null);
  const read = normaliseChannel({ id: 'x', name: ' My  ', aspectRatio: '7:3', lengthSeconds: 'abc', characters: [{ name: '', description: 'ghost' }, { name: 'Momo', picture: 'https://example.com/a.png' }], narrator: { bad: true }, usedTopics: ['a', 'a', 3] })!;
  assert.deepEqual([read.name, read.aspectRatio, read.lengthSeconds, read.narrator], ['My', '', '', undefined]);
  assert.deepEqual(read.characters, [{ name: 'Momo', description: '' }], 'only a picture kept inside the app is stored');
  assert.deepEqual(read.usedTopics, ['a']);
  assert.deepEqual(normaliseChannel(channel({ aspectRatio: '9:16' })), channel({ aspectRatio: '9:16' }));
});

test('channels can be added, changed and removed, and problems are named', () => {
  const list = putChannel([], channel(), NOW);
  assert.equal(putChannel(list, channel({ tone: 'warm' }))[0].tone, 'warm');
  assert.equal(putChannel(list, channel({ tone: 'warm' })).length, 1);
  assert.deepEqual(removeChannel(list, 'c1'), []);
  assert.deepEqual(channelProblems(channel(), list), []);
  assert.match(channelProblems(channel({ id: 'c2', name: 'little tales' }), list)[0], /already have/);
  assert.equal(channelProblems(channel({ name: '', lengthSeconds: '0', secondsPerShot: '900', characters: [{ name: '', description: 'a fox' }] }), []).length, 4);
});

test('saving a channel starts from what is saved now and keeps the other settings', async () => {
  const store = createScriptGenStore(createMemoryBackend());
  await store.saveSettings({ ...EMPTY_SETTINGS(), topicTypes: types });
  await saveChannels(store, (list) => putChannel(list, channel()));
  await saveChannels(store, (list) => markTopicUsed(list, 'c1', 'a1'));
  const settings = await store.getSettings();
  assert.equal(settings.topicTypes?.length, 3);
  assert.deepEqual(channelsOf(settings)[0].usedTopics, ['a1']);
});

test('the next topics are unused ones of the channel, and the types take turns', () => {
  assert.deepEqual(nextTopics(types, channel()).map((row) => row.topic), ['a1', 'b1', 'a2', 'b2', 'a3']);
  assert.deepEqual(nextTopics(types, channel({ typeIds: ['Cartoon:b'] })).map((row) => row.topic), ['b1', 'b2']);
  let list = markTopicUsed([channel()], 'c1', '  A1 ');
  list = hideTopic(list, 'c1', 'b1');
  assert.deepEqual(nextTopics(types, list[0]).map((row) => row.topic), ['a2', 'b2', 'a3']);
  assert.equal(markTopicUsed(list, 'c1', 'a1')[0].usedTopics.length, 1, 'the same topic is kept once');
  assert.equal(channelTypes(types, channel({ typeIds: ['Cartoon:deleted'] })).length, 2, 'a channel whose types are gone uses the whole niche');
  assert.deepEqual(nextTopics(types, channel({ usedTopics: ['a1', 'a2', 'a3', 'b1', 'b2'] })), []);
});

test('the model reads what the channel is about', () => {
  const said = channelForIdeas(channel({ about: 'Small animals help each other.', characters: [{ name: 'Momo', description: 'a red squirrel' }], madeForKids: true }));
  for (const niche of ['Cartoon', 'Action', 'Horror']) {
    const selected = channel({ niche, madeForKids: true, mustAvoid: 'storms' });
    for (const notes of [channelForIdeas(selected), reelFromChannel(selected).scriptNotes]) {
      assert.match(notes, /for children/);
      assert.match(notes, /storms/);
      assert.doesNotMatch(notes, /nothing frightening|unsafe to copy/);
    }
  }
  assert.match(said, /Small animals help/);
  assert.match(said, /Momo, a red squirrel/);
  assert.match(ideasPrompt('Cartoon', 'A', [], said), /for children/);
  assert.doesNotMatch(ideasPrompt('Cartoon', 'A', []), /channel/);
});

test('a film of a channel starts with its choices, and AI filling leaves them alone', () => {
  const c = channel({ language: 'Hindi in Devanagari', lengthSeconds: '45', aspectRatio: '9:16', tone: 'warm', styleId: 'VS-10', look: 'orange and teal', mustAvoid: 'fighting', music: 'soft flute', madeForKids: true });
  const run = runFor(c, { mustAvoid: 'storms' });
  assert.equal(run.brief.narrationLanguage, 'Hindi in Devanagari');
  assert.equal(run.brief.aspectRatio, '9:16');
  assert.match(run.brief.visualStyle, /soft storybook art; orange and teal/);
  assert.equal(run.styleId, 'VS-10');
  assert.match(run.brief.mustAvoid, /storms.*fighting/);
  assert.match(run.brief.extras, /youtube/);
  for (const key of ['narrationLanguage', 'aspectRatio', 'tone', 'visualStyle', 'mustAvoid', 'extras', 'lengthSeconds']) assert.ok(!run.defaulted.includes(key), `${key} still counts as a default`);
  assert.deepEqual(run.channel, { id: 'c1', name: 'Little Tales', music: 'soft flute', madeForKids: true });
  const plain = nicheSetupOf(EMPTY_SETTINGS(), 'Cartoon');
  assert.deepEqual(channelSetup(plain, null), plain);
  assert.deepEqual(channelSetup(plain, channel()), plain, 'an empty channel follows the niche');
  assert.ok(CHANNEL_BRIEF_KEYS.every((key) => key in plain));
});

test('a kids channel answers "made for kids: yes", and the model does not change it', () => {
  const run = runFor(channel({ madeForKids: true }));
  assert.equal(youtubeOf(run).madeForKids, 'yes');
  assert.equal(youtubeHasText(youtubeOf(run)), false, 'the answer alone is not a written form');
  assert.equal(mergeAiYoutube(run, { madeForKids: 'no', madeForKidsReason: 'For adults.' }).youtube.madeForKids, 'yes');
  assert.equal(youtubeOf(runFor(channel())).madeForKids, 'no');
});

test('an import fills only what the project does not have', () => {
  const narrator = narratorFromProfile(lockVoice({ engine: 'edge', voice: 'hi-IN-SwaraNeural', rate: 0, pitch: 0, volume: 0 }));
  const picture = 'data:image/jpeg;base64,AAAA';
  const c = channel({ narrator, characters: [{ name: 'Momo', description: '', picture }, { name: 'Tara', description: '', picture }] });
  const state = { storyBible: {}, references: [
    { type: 'character', name: 'Momo the Squirrel', imageUrl: null }, { type: 'character', name: 'Tara', imageUrl: 'own.png' }, { type: 'location', name: 'Momo', imageUrl: null },
  ] };
  const result = applyChannelToProject(state, c);
  assert.equal(result.voice, true);
  assert.deepEqual(result.pictures, ['Momo the Squirrel']);
  assert.deepEqual(result.state.references.map((entry) => entry.imageUrl), [picture, 'own.png', null]);
  assert.equal(applyChannelToProject({ ...state, storyBible: { narratorVoice: narrator } }, c).voice, false);
  assert.equal(applyChannelToProject(state, null).state, state);
});

test('the starting points use types, styles and caption looks the app has', () => {
  const list = topicTypesOf(EMPTY_SETTINGS());
  assert.equal(CHANNEL_STARTS.length, 4);
  for (const start of CHANNEL_STARTS) {
    const made = channelFromStart(start, list, []);
    assert.equal(made.channel.typeIds.length, start.types.length + (start.ownType ? 1 : 0), `${start.id}: a type name is not in the list`);
    assert.ok(nextTopics(made.topicTypes, made.channel).length >= 5, `${start.id}: too few topics`);
    assert.deepEqual(normaliseChannel(made.channel), made.channel, `${start.id}: a choice is not one the app knows`);
    assert.ok(CAPTION_STYLES.some((entry) => entry.id === made.channel.captionStyleId), `${start.id}: caption look`);
    assert.deepEqual(channelProblems(made.channel, []), []);
  }
  const twice = channelFromStart(CHANNEL_STARTS[0], list, [channelFromStart(CHANNEL_STARTS[0], list, []).channel]);
  assert.match(twice.channel.name, / 2$/);
  const jingles = CHANNEL_STARTS.find((start) => start.ownType)!;
  const once = channelFromStart(jingles, list, []).topicTypes;
  assert.equal(channelFromStart(jingles, once, []).topicTypes, once, 'the own type is added once');
  assert.equal(CHANNEL_STARTS.find((start) => start.id === 'kids-stories')?.channel.madeForKids, true);
  assert.match(CHANNEL_STARTS.find((start) => start.id === 'devotional-stories')?.note ?? '', /source you trust/);
  assert.match(CHANNEL_STARTS.find((start) => start.id === 'devotional-stories')?.channel.mustAvoid ?? '', /invented verses/);
});

test('channels are in the backup, and a restore keeps a changed channel unless asked', async () => {
  const source = createScriptGenStore(createMemoryBackend());
  await saveChannels(source, (list) => putChannel(list, channel(), NOW));
  const backup = await makeBackup(source);
  const target = createScriptGenStore(createMemoryBackend());
  assert.equal((await restoreBackup(target, backup)).restored.channels, 1);
  assert.equal(channelsOf(await target.getSettings())[0].name, 'Little Tales');
  await saveChannels(target, (list) => putChannel(list, channel({ tone: 'mine' })));
  assert.deepEqual((await restoreBackup(target, backup)).kept, ['Little Tales']);
  assert.equal(channelsOf(await target.getSettings())[0].tone, 'mine');
  await restoreBackup(target, backup, { overwrite: true });
  assert.equal(channelsOf(await target.getSettings())[0].tone, '');
});

test('Reel Maker takes what fits and says what does not', () => {
  const narrator = narratorFromProfile(lockVoice({ engine: 'edge', voice: 'hi-IN-SwaraNeural', rate: 0, pitch: 0, volume: 0 }));
  const short = reelFromChannel(channel({ language: 'Hindi in Devanagari', lengthSeconds: '40', aspectRatio: '9:16', narrator, mustAvoid: 'brands' }));
  assert.deepEqual([short.language, short.format, short.voice, short.notes.length], ['hi', '9:16', 'hi-IN-SwaraNeural', 0]);
  assert.ok(short.lengthSec === 35 || short.lengthSec === 45);
  assert.match(short.scriptNotes, /Keep out: brands/);
  const long = reelFromChannel(channel({ language: 'Gujarati in Gujarati script', lengthSeconds: '300', narrator }));
  assert.deepEqual([long.language, long.lengthSec, long.voice, long.notes.length], [undefined, undefined, undefined, 2]);
  assert.equal(languageCode('Klingon'), '');
});

test('the character lines are one per character', () => {
  assert.deepEqual(characterLines(channel({ characters: [{ name: 'Momo', description: 'a red\nsquirrel' }, { name: ' ', description: 'x' }] })), ['Momo, a red squirrel']);
});
