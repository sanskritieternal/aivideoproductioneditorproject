// ADD-05: a series of five episodes with one cast. Faces, clothes, voices and story facts stay the same, and one episode is made again alone.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ReferenceItem, ShotPrompt, StoryBible } from '../types';
import { cutAt, episodesFromText, isEpisodeLine, joinParagraphs, lengthBreaks, moveBreak, namedBreaks, removeEpisode, addEpisode, roughEpisodeCount, splitParagraphs } from './episodeBreaks.ts';
import { addNameToShot, checkLocks, lockUse, withoutSeriesLocks, withSeriesLocks } from './continuityLocks.ts';
import { GENRE_CARDS } from './genreCards.ts';
import { buildEpisodeProject, changedSinceSend, isOpenEpisode, makeFinal, recordFinal, recordSend, refreshLocks, sendProblem } from './sendEpisode.ts';
import { changeEpisode, changeMember, episodeState, newEpisode, newSeason, newSeries, seriesFromProject, setEpisodeLook, takeCast } from './series.ts';
import { createMemoryBackend, createSeriesStore, makeBackup, parseBackup, restoreBackup } from './store.ts';
import type { Series } from './types.ts';

const NOW = '2026-12-23T10:00:00.000Z';
const RED = 'red cotton saree with a thin gold border, sleeves to the elbow';
const HURT = 'red cotton saree torn at the left shoulder; white bandage on the left wrist';
const HAIR = 'one long loose braid over the right shoulder';
const empty: StoryBible = { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' };

const five = (): Series => newSeries('Asli Malkin', {
  genreId: 'hidden-identity', world: 'A sweet shop family in Jaipur.',
  cast: [
    { id: 'meera', kind: 'character', name: 'Meera', description: 'Woman of 28, oval face, small scar over the left eyebrow', imageUrl: 'data:image/png;base64,AAAA', facts: 'She owns the shop and nobody knows it.', voice: { voiceType: 'woman', elevenLabsVoiceId: 'voice-7' }, looks: [{ id: 'day', name: 'Everyday', clothes: RED, hair: HAIR }, { id: 'hurt', name: 'Injured', clothes: HURT, hair: HAIR }] },
    { id: 'shop', kind: 'place', name: 'Sweet shop', description: 'Narrow old shop', looks: [{ id: 'shop-day', name: 'By day', place: 'blue tiled counter, brass scales on the left' }, { id: 'shop-night', name: 'At night', place: 'blue tiled counter, one bare bulb' }] },
    { id: 'chain', kind: 'prop', name: 'necklace', description: 'Old necklace', looks: [{ id: 'chain-1', name: 'Normal', place: 'silver necklace with one green stone' }] },
  ],
  seasons: [newSeason(1, [1, 2, 3, 4, 5].map((n) => newEpisode({ id: `ep${n}`, title: `Episode ${n}`, goal: `Goal ${n}`, script: `INT. SWEET SHOP - DAY\n\nMeera waits. This is part ${n}.` })))],
}, NOW);

const shots: ShotPrompt[] = [
  { shot: 1, sceneNumber: 1, prompt: 'Meera counts money', description: '', characters: ['Meera'], environment: 'Sweet shop' },
  { shot: 2, sceneNumber: 2, prompt: 'Meera hides the necklace', description: '', characters: ['Meera'], environment: 'Sweet shop', products: ['scales'] },
];

test('five episodes: the same face, clothes, voice, place and facts in every project', () => {
  const series = five();
  const projects = series.seasons[0].episodes.map((episode) => buildEpisodeProject(series, episode.id, empty, NOW));
  assert.equal(projects.length, 5);
  for (const [index, project] of projects.entries()) {
    assert.deepEqual(project.references, projects[0].references);
    assert.deepEqual(project.storyBible.seriesEpisode!.locks, projects[0].storyBible.seriesEpisode!.locks);
    assert.equal(project.storyBible.seriesEpisode!.episodeNumber, index + 1);
    assert.equal(project.storyBible.productionFormat, 'microdrama');
    assert.equal(project.storyBible.videoResolution, '480p');
    assert.match(project.storyBible.script, new RegExp(`part ${index + 1}`));
    const prompt = withSeriesLocks('Meera counts money in the shop.', shots[0], project.storyBible);
    assert.ok(prompt.includes(RED) && prompt.includes(HAIR) && prompt.includes('blue tiled counter, brass scales on the left'), prompt);
  }
  const meera = projects[4].references[0];
  assert.equal(meera.imageUrl, 'data:image/png;base64,AAAA');
  assert.equal(meera.elevenLabsVoiceId, 'voice-7');
});

test('facts reach the world rules and never the picture prompt', () => {
  const world = { rules: 'No magic.', history: '' } as unknown as StoryBible['worldbuilding'];
  const project = buildEpisodeProject(five(), 'ep1', { ...empty, worldbuilding: world }, NOW);
  assert.match(project.storyBible.worldbuilding!.rules, /No magic\.[\s\S]*Meera: She owns the shop/);
  assert.ok(!project.references[0].prompt.includes('owns'));
});

test('one episode is made again alone', () => {
  let series = five();
  for (const episode of series.seasons[0].episodes) series = recordSend(series, episode.id, { path: `C:/films/${episode.id}`, name: episode.id }, NOW);
  const before = structuredClone(series);
  series = changeEpisode(series, 'ep3', { script: 'INT. SWEET SHOP - NIGHT\n\nMeera says it aloud.' });
  assert.deepEqual(series.seasons[0].episodes.map((episode) => changedSinceSend(series, episode)), [false, false, true, false, false]);
  const again = buildEpisodeProject(series, 'ep3', empty, NOW);
  assert.match(again.storyBible.title!, /Episode 3 \(remake 1\)/);
  series = recordSend(series, 'ep3', { path: 'C:/films/ep3-again', name: 'again' }, NOW);
  const after = series.seasons[0].episodes;
  for (const index of [0, 1, 3, 4]) assert.deepEqual(after[index], before.seasons[0].episodes[index]);
  assert.deepEqual(after[2].sends.map((send) => send.projectPath), ['C:/films/ep3', 'C:/films/ep3-again']);
  assert.deepEqual(again.references, buildEpisodeProject(before, 'ep3', empty, NOW).references);
});

test('draft first, then final; the other fields of the project stay', () => {
  const series = recordSend(five(), 'ep1', { path: 'p', name: 'n' }, NOW);
  const draft = buildEpisodeProject(five(), 'ep1', empty, NOW).storyBible;
  assert.equal(episodeState(series.seasons[0].episodes[0]), '480p draft');
  const final = makeFinal(draft);
  assert.deepEqual({ ...final, videoResolution: draft.videoResolution, seriesEpisode: draft.seriesEpisode }, draft);
  assert.equal(final.videoResolution, '1080p');
  assert.equal(final.seriesEpisode!.stage, 'final');
  assert.equal(episodeState(recordFinal(series, 'ep1').seasons[0].episodes[0]), 'Final');
  assert.ok(isOpenEpisode(draft, series, 'ep1') === (draft.seriesEpisode!.seriesId === series.id));
  assert.equal(makeFinal(empty), empty);
  assert.match(sendProblem(changeEpisode(series, 'ep2', { script: ' ' }), 'ep2'), /no script/);
});

test('a look from a scene on: before it the old clothes, after it the injured look', () => {
  let series = five();
  series = changeEpisode(series, 'ep2', (episode) => setEpisodeLook(episode, { castId: 'meera', lookId: 'hurt', fromScene: 2 }));
  const project = buildEpisodeProject(series, 'ep2', empty, NOW);
  assert.ok(withSeriesLocks('x', shots[0], project.storyBible).includes(RED));
  const second = withSeriesLocks('x', shots[1], project.storyBible);
  assert.ok(second.includes(HURT) && !second.includes(RED));
  assert.deepEqual(project.references[0].outfits!.map((outfit) => outfit.name), ['Everyday', 'Injured']);
  // An outfit chosen on the shot wins, and the check says so.
  const chosen = { ...shots[1], outfitSelections: { 'series-meera': 'series-day' } };
  assert.ok(withSeriesLocks('x', chosen, project.storyBible).includes(RED));
  assert.ok(checkLocks([chosen], project.storyBible.seriesEpisode).some((entry) => entry.what === 'other-look'));
  const own = { ...shots[1], outfitSelections: { 'series-meera': 'mine' } };
  const ownPrompt = withSeriesLocks('x', own, project.storyBible);
  assert.ok(!ownPrompt.includes(HURT) && ownPrompt.includes(HAIR));
});

test('the locks run twice without doubling, keep later text and stay before Midjourney parameters', () => {
  const bible = buildEpisodeProject(five(), 'ep1', empty, NOW).storyBible;
  const once = withSeriesLocks('Meera sits.', shots[0], bible);
  assert.equal(withSeriesLocks(once, shots[0], bible), once);
  const longer = withSeriesLocks(`${once} Use the elements.`, shots[0], bible);
  assert.equal(longer.split(RED).length, 2);
  assert.ok(longer.includes('Use the elements.'));
  assert.equal(withoutSeriesLocks(once), 'Meera sits.');
  assert.match(withSeriesLocks('Meera sits --ar 9:16 --no rain', shots[0], bible), /End of fixed details\. --ar 9:16 --no rain$/);
});

test('missing lock: the necklace is named but not listed; the fix lists it', () => {
  const bible = buildEpisodeProject(five(), 'ep1', empty, NOW).storyBible;
  const link = bible.seriesEpisode!;
  const problems = checkLocks(shots, link);
  assert.deepEqual(problems.map((entry) => [entry.shot, entry.name, entry.what]), [[2, 'necklace', 'not-listed']]);
  const lock = link.locks.find((entry) => entry.name === 'necklace')!;
  assert.deepEqual(lockUse(lock, shots, link), { used: 0, needed: 1 });
  const fixed = [shots[0], addNameToShot(shots[1], { kind: 'prop', name: 'necklace' })];
  assert.deepEqual(checkLocks(fixed, link), []);
  assert.deepEqual(lockUse(lock, fixed, link), { used: 1, needed: 1 });
  assert.deepEqual(fixed[1].products, ['scales', 'necklace']);
  assert.ok(withSeriesLocks('x', fixed[1], bible).includes('silver necklace with one green stone'));
  const burst = [{ ...shots[0], burstFrame: { prompt: 'Twenty views of Meera' } } as unknown as ShotPrompt];
  assert.ok(checkLocks(burst, link).some((entry) => entry.what === 'burst'));
});

test('an old project opens unchanged: same prompt, no problems, no new fields', () => {
  const old: StoryBible = { ...empty, title: 'Old film', script: 'Meera walks.', microdrama: { hook: 'a', escalation: 'b', freeze: 'c' } };
  const copy = structuredClone(old);
  const prompt = '  Meera walks --ar 16:9 ';
  assert.equal(withSeriesLocks(prompt, shots[0], old), prompt);
  assert.deepEqual(checkLocks(shots, old.seriesEpisode), []);
  assert.deepEqual(refreshLocks(old, [], five()), { storyBible: old, references: [] });
  assert.deepEqual(old, copy);
  assert.ok(!('seriesEpisode' in old));
});

test('a series from old Microdrama text copies it and leaves the project alone', () => {
  const old: StoryBible = { ...empty, title: 'Old film', script: 'A film script.', microdrama: { hook: 'Hook text', escalation: 'Middle', freeze: 'End' } };
  const copy = structuredClone(old);
  const made = seriesFromProject(old, []);
  for (const words of ['Hook text', 'Middle', 'End']) assert.ok(made.seasons[0].episodes[0].script.includes(words));
  assert.deepEqual(old, copy);
  assert.equal(seriesFromProject({ ...empty, script: 'Only a script' }, []).seasons[0].episodes[0].script, 'Only a script');
});

test('taking a cast fills empty fields and never replaces a face', () => {
  const refs = [{ id: 'r', type: 'character', name: 'meera', description: 'other', prompt: 'p', imageUrl: 'new.png', isGenerating: false }, { id: 's', type: 'environment', name: 'Roof', description: 'flat roof', prompt: '', imageUrl: '', isGenerating: false }] as ReferenceItem[];
  const result = takeCast(five(), refs);
  assert.equal(result.added, 1);
  assert.equal(result.series.cast.find((member) => member.id === 'meera')!.imageUrl, 'data:image/png;base64,AAAA');
  assert.equal(result.series.cast.find((member) => member.id === 'meera')!.imagePrompt, 'p');
});

test('changed fixed words reach the open project; its script, shots and own outfits stay', () => {
  const series = five();
  const project = buildEpisodeProject(series, 'ep1', empty, NOW);
  const mine = project.references.map((entry) => (entry.id === 'series-meera' ? { ...entry, outfits: [...entry.outfits!.map((outfit) => ({ ...outfit, imageUrl: 'made.png' })), { id: 'own', name: 'Own', prompt: 'coat' }] } : entry));
  const changed = changeMember(series, 'meera', { looks: [{ id: 'day', name: 'Everyday', clothes: 'green saree', hair: HAIR }] });
  const next = refreshLocks({ ...project.storyBible, script: 'my script' }, mine, changed);
  assert.equal(next.storyBible.script, 'my script');
  assert.ok(withSeriesLocks('x', shots[0], next.storyBible).includes('green saree'));
  assert.deepEqual(next.references[0].outfits!.map((outfit) => [outfit.id, outfit.imageUrl]), [['series-day', 'made.png'], ['own', undefined]]);
});

test('episode breaks: headings in English and Hindi, by length, and moving a break loses no word', () => {
  for (const line of ['Episode 2', 'EP. 12: The ring', '\u090F\u092A\u093F\u0938\u094B\u0921 3', '\u092D\u093E\u0917 \u0968']) assert.ok(isEpisodeLine(line), line);
  for (const line of ['Episode', 'He ate part of 3 apples', '\u092D\u093E\u0917 \u091C\u093E\u0913']) assert.ok(!isEpisodeLine(line), line);
  const text = Array.from({ length: 30 }, (_, n) => `Paragraph ${n} ${'word '.repeat(20)}${n % 6 === 4 ? 'who is there?' : 'end.'}`).join('\n\n');
  const paragraphs = splitParagraphs(text);
  const starts = lengthBreaks(paragraphs, 5);
  assert.equal(starts.length, 5);
  for (const start of starts.slice(1)) assert.match(paragraphs[start - 1], /\?$/);
  assert.equal(joinParagraphs(cutAt(paragraphs, starts)), joinParagraphs(paragraphs));
  assert.deepEqual(namedBreaks(['Title page', 'Episode 1', 'a', 'Episode 2', 'b']), [0, 3]);
  assert.ok(roughEpisodeCount(text, 90, 'script') >= 3);
  assert.equal(lengthBreaks(['one'], 5).length, 1);

  let series = newSeries('x', { seasons: [newSeason(1, episodesFromText(text, 'script', starts))] }, NOW);
  const seasonId = series.seasons[0].id;
  const all = (key: 'source' | 'script') => joinParagraphs(series.seasons[0].episodes.map((episode) => episode[key]));
  const whole = all('source');
  for (const [index, by] of [[0, 2], [1, -3], [3, 1], [0, -100]]) {
    const result = moveBreak(series, seasonId, index, by);
    assert.ok(result.moved);
    series = result.series;
    assert.equal(all('source'), whole);
    assert.equal(all('script'), whole);
  }
  assert.equal(splitParagraphs(series.seasons[0].episodes[0].source).length, 1);
  assert.equal(moveBreak(series, seasonId, 0, -1).moved, false);
  // A script the user changed is not cut; only the imported piece moves.
  const id = series.seasons[0].episodes[0].id;
  series = changeEpisode(series, id, { script: 'My own script' });
  const kept = moveBreak(series, seasonId, 0, 1);
  assert.equal(kept.series.seasons[0].episodes[0].script, 'My own script');
  assert.equal(kept.scriptsKept, true);
});

test('adding and removing episodes; the paywall goes with its episode', () => {
  let series = five();
  const seasonId = series.seasons[0].id;
  series.seasons[0].paywallAfterEpisodeId = 'ep2';
  series = addEpisode(series, seasonId, 'ep2');
  assert.equal(series.seasons[0].episodes.length, 6);
  assert.equal(series.seasons[0].episodes[3].id, 'ep3');
  assert.equal(removeEpisode(series, seasonId, 'ep2').seasons[0].paywallAfterEpisodeId, undefined);
});

test('the store survives a restart; two changes at once are both kept', async () => {
  const disk = new Map<string, unknown>();
  const first = createSeriesStore(createMemoryBackend(disk));
  const saved = await first.save(five());
  await Promise.all([first.update(saved.id, (series) => ({ ...series, idea: 'A' })), first.update(saved.id, (series) => ({ ...series, world: 'B' }))]);
  const again = await createSeriesStore(createMemoryBackend(disk)).get(saved.id);
  assert.equal(again!.idea, 'A');
  assert.equal(again!.world, 'B');
  assert.equal(again!.seasons[0].episodes.length, 5);
});

test('backup: restored whole, never over a newer series, and other files are refused', async () => {
  const store = createSeriesStore(createMemoryBackend());
  const saved = await store.save(five());
  const file = makeBackup([saved]);
  const other = createSeriesStore(createMemoryBackend());
  assert.deepEqual(await restoreBackup(other, parseBackup(file), () => 'n'), { added: 1, copies: 0, same: 0 });
  assert.deepEqual(await other.get(saved.id), saved);
  await store.update(saved.id, (series) => ({ ...series, idea: 'newer' }));
  assert.deepEqual(await restoreBackup(store, parseBackup(file), () => 'copy-1'), { added: 0, copies: 1, same: 0 });
  assert.equal((await store.get(saved.id))!.idea, 'newer');
  assert.equal((await store.get('copy-1'))!.idea, '');
  assert.throws(() => parseBackup('{"kind":"other"}'), /not a series backup/);
  assert.throws(() => parseBackup('nonsense'), /not a series backup/);
});

test('six genre cards, each complete', () => {
  assert.deepEqual(GENRE_CARDS.map((card) => card.id), ['revenge', 'hidden-identity', 'family-secrets', 'second-chance', 'rebirth', 'workplace-comedy']);
  for (const card of GENRE_CARDS) assert.ok(card.expect.length >= 3 && card.hooks.length >= 3 && card.wornOut.length >= 3 && card.about);
});

test('the Concept detail of a reference is kept in the series cast and reaches every episode project', () => {
  const ref = { id: 'r1', type: 'character', name: 'Kael', description: 'tall, scarred', prompt: 'a tall scarred man', imageUrl: '', isGenerating: false, backstory: 'Raised by the river guild.', characterGoals: 'Reach the gate.', doDontRules: 'Never smiles.', consistencyLocks: ['scar over the left eye'], tags: ['hero'], useNotesInPrompts: true } as ReferenceItem;
  const taken = takeCast(newSeries('Detail', { seasons: [newSeason(1, [newEpisode({ title: 'One', script: 'KAEL runs.' })])] }), [ref], { r1: { characterSheetUrl: 'data:image/png;base64,AAAA' } });
  const member = taken.series.cast[0];
  assert.equal(member.profile?.backstory, 'Raised by the river guild.');
  assert.equal(member.profile?.characterSheetUrl, 'data:image/png;base64,AAAA');
  assert.deepEqual(member.profile?.consistencyLocks, ['scar over the left eye']);
  const built = buildEpisodeProject(taken.series, taken.series.seasons[0].episodes[0].id, empty, NOW);
  const sent = built.references.find((entry) => entry.name === 'Kael');
  assert.equal(sent?.backstory, 'Raised by the river guild.');
  assert.equal(sent?.doDontRules, 'Never smiles.');
  assert.equal(sent?.useNotesInPrompts, true);
  assert.equal(sent?.description, 'tall, scarred');
  // what the series already holds is not replaced when the cast is taken again
  const changed = takeCast(changeMember(taken.series, member.id, { profile: { ...member.profile, backstory: 'Edited in the series.' } }), [{ ...ref, backstory: 'Different.', characterArc: 'Falls, then rises.' }]);
  assert.equal(changed.series.cast[0].profile?.backstory, 'Edited in the series.');
  assert.equal(changed.series.cast[0].profile?.characterArc, 'Falls, then rises.');
});

test('a change to the cast detail makes the sent project out of date', () => {
  const made = newSeries('Mark', { seasons: [newSeason(1, [newEpisode({ title: 'One', script: 'KAEL runs.' })])] });
  const withCast = takeCast(made, [{ id: 'r1', type: 'character', name: 'Kael', description: 'tall', prompt: '', imageUrl: '', isGenerating: false } as ReferenceItem]).series;
  const episodeId = withCast.seasons[0].episodes[0].id;
  const sent = recordSend(withCast, episodeId, { path: 'x', name: 'x' }, NOW);
  assert.equal(changedSinceSend(sent, sent.seasons[0].episodes[0]), false);
  const edited = changeMember(sent, sent.cast[0].id, { profile: { backstory: 'New.' } });
  assert.equal(changedSinceSend(edited, edited.seasons[0].episodes[0]), true);
});
