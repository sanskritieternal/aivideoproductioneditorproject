import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyPackaging, isPackClip, packagingPlan, packId, type PackClip } from './packaging.ts';
import { askRecap, buildRecapQuestion, buildTeaser, fitRecap, pickRecapClips, readRecap, RECAP_MAX_WORDS, recapLength } from './recap.ts';
import { newEpisode, newSeries } from './series.ts';
import type { Series } from './types.ts';

const series = (): Series => {
  const s = newSeries('Hall');
  s.seasons[0].episodes = [newEpisode({ id: 'e1', title: 'One' }), newEpisode({ id: 'e2', title: 'Two', recap: { text: 'Meera found the key. The door opened.', clipIds: [], at: 't' } })];
  s.episodeSeconds = 90;
  return s;
};
const sentence = (n: number) => Array.from({ length: n }, (_, at) => `w${at}`).join(' ');

test('recap length is words at 2.6 per second with a limit of 52 words', () => {
  assert.equal(RECAP_MAX_WORDS, 52);
  assert.deepEqual(recapLength(sentence(52)), { words: 52, seconds: 20, tooLong: false });
  assert.equal(recapLength(sentence(53)).tooLong, true);
  assert.deepEqual(recapLength('  '), { words: 0, seconds: 0, tooLong: false });
});

test('fitRecap trims at a sentence, keeps a short text and cuts one long sentence at a word', () => {
  assert.equal(fitRecap('One two. Three four.'), 'One two. Three four.');
  const text = `${sentence(30)}. ${sentence(30)}. ${sentence(5)}.`;
  const fitted = fitRecap(text);
  assert.equal(fitted, `${sentence(30)}.`);
  assert.ok(recapLength(fitted).words <= 52);
  const one = fitRecap(`${sentence(80)}`);
  assert.equal(recapLength(one).words, 52);
  assert.match(one, /\.$/);
  assert.equal(fitRecap('A b c. D e f.', 3), 'A b c.');
  assert.equal(fitRecap('\u0930\u093E\u092E \u0906\u092F\u093E\u0964 \u0938\u0940\u0924\u093E \u0917\u0908\u0964', 3), '\u0930\u093E\u092E \u0906\u092F\u093E\u0964');
});

test('the recap question needs a later episode and a story so far and forbids spoilers', () => {
  const s = series();
  const { prompt } = buildRecapQuestion(s, 'e2', 'Meera has the key.');
  assert.match(prompt, /at most 52 words/);
  assert.match(prompt, /Meera has the key\./);
  assert.match(prompt, /Do not reveal anything that happens in this episode/);
  assert.throws(() => buildRecapQuestion(s, 'e1', 'x'), /first episode/);
  assert.throws(() => buildRecapQuestion(s, 'e2', '  '), /no story so far/);
  assert.throws(() => buildRecapQuestion(s, 'zz', 'x'), /not in the series/);
});

test('the model answer is read and trimmed to fit', async () => {
  const long = JSON.stringify({ recap: `${sentence(40)}. ${sentence(40)}.` });
  const read = readRecap(long);
  assert.equal(read.trimmed, true);
  assert.equal(read.words, 40);
  assert.equal(readRecap('```json\n{"recap":"Short one."}\n```').trimmed, false);
  assert.throws(() => readRecap('{"recap":""}'), /no recap/);
  assert.throws(() => readRecap('nonsense'), /did not answer/);
  const asked = await askRecap(series(), 'e2', 'Facts.', async () => '{"recap":"Meera found it."}');
  assert.equal(asked.text, 'Meera found it.');
});

test('recap clips come only from the previous episode, filmed shots, at most six, in order', () => {
  const shots = Array.from({ length: 12 }, (_, at) => ({ id: `s${at}`, episodeId: 'e1', filmed: at !== 3, important: at === 11 }));
  const picked = pickRecapClips(shots, 6);
  assert.equal(picked.length, 6);
  assert.ok(picked.includes('s11'));
  assert.ok(!picked.includes('s3'));
  assert.deepEqual([...picked].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))), picked);
  assert.deepEqual(pickRecapClips(shots.slice(0, 3), 6), ['s0', 's1', 's2']);
  const mixed = [{ id: 'a', episodeId: 'e1', filmed: true }, { id: 'b', episodeId: 'e0', filmed: true }, { id: 'c', filmed: false }];
  assert.deepEqual(pickRecapClips(mixed, 6, 'e1'), ['a']);
  assert.deepEqual(pickRecapClips(mixed, 0), []);
  assert.deepEqual(pickRecapClips([], 6), []);
});

test('teaser from the cliffhanger and the open secrets', () => {
  assert.equal(buildTeaser({ cliffhanger: 'The door opens', openSecrets: ['Who sent the letter?', 'Where is Dev?', 'third'] }), 'Next time: The door opens. Still unknown: Who sent the letter?; Where is Dev?.');
  assert.equal(buildTeaser({ cliffhanger: '', openSecrets: [] }), '');
  assert.equal(buildTeaser({ cliffhanger: 'He is alive!', openSecrets: [] }), 'Next time: He is alive!');
  assert.ok(recapLength(buildTeaser({ cliffhanger: sentence(60), openSecrets: [] })).words <= 30);
});

// ---- packaging ---------------------------------------------------------------------------------------------------------------

test('packaging plan: recap only for later episodes, intro and end card when set', () => {
  const s = series();
  s.packaging = { introUrl: 'intro.mp4', introSeconds: 4, endCardUrl: 'end.png', mode: 'final-cut' };
  const first = packagingPlan(s, s.seasons[0].episodes[0]);
  assert.deepEqual(first.items.map((item) => item.kind), ['intro', 'episode', 'endcard']);
  assert.equal(first.totalSeconds, 4 + 90 + 5);
  const second = packagingPlan(s, s.seasons[0].episodes[1]);
  assert.deepEqual(second.items.map((item) => item.kind), ['recap', 'intro', 'episode', 'endcard']);
  assert.ok(second.items[0].seconds > 0 && second.items[0].seconds <= 20);
  assert.equal(second.automatic, true);
  assert.deepEqual(packagingPlan(series(), series().seasons[0].episodes[0]).items.map((item) => item.kind), ['episode']);
  s.packaging.mode = 'manual';
  assert.equal(packagingPlan(s, s.seasons[0].episodes[0]).automatic, false);
});

const cut = (): PackClip[] => [
  { id: 'c1', trackId: 'video-1', start: 0, end: 10, duration: 10 },
  { id: 'c2', trackId: 'video-1', start: 10, end: 25, duration: 15 },
];
const make = (item: { url?: string }, base: PackClip): PackClip & { url?: string } => ({ ...base, url: item.url });

test('applyPackaging puts the intro first, shifts the cut and adds the end card once', () => {
  const s = series();
  s.packaging = { introUrl: 'i.mp4', introSeconds: 4, endCardUrl: 'e.png', endCardSeconds: 3 };
  const plan = packagingPlan(s, s.seasons[0].episodes[0]);
  const original = cut();
  const out = applyPackaging(original, plan, make);
  assert.deepEqual(original, cut()); // not changed
  assert.deepEqual(out.map((clip) => [clip.id, clip.start, clip.end]), [[packId('intro'), 0, 4], ['c1', 4, 14], ['c2', 14, 29], [packId('endcard'), 29, 32]]);
  assert.equal(out.filter(isPackClip).length, 2);
});

test('applyPackaging is idempotent and a re-cut never doubles the clips', () => {
  const s = series();
  s.packaging = { introUrl: 'i.mp4', introSeconds: 4, endCardUrl: 'e.png', endCardSeconds: 3 };
  const plan = packagingPlan(s, s.seasons[0].episodes[0]);
  const once = applyPackaging(cut(), plan, make);
  const twice = applyPackaging(once, plan, make);
  assert.deepEqual(twice, once);
  // the cut is trimmed, then packaged again
  const recut = once.map((clip) => (clip.id === 'c2' ? { ...clip, end: 24, duration: 10 } : clip));
  const again = applyPackaging(recut, plan, make);
  assert.equal(again.filter(isPackClip).length, 2);
  assert.deepEqual(again.map((clip) => clip.id), [packId('intro'), 'c1', 'c2', packId('endcard')]);
  assert.equal(again.find((clip) => clip.id === packId('endcard'))?.start, 24);
  // the intro gets longer: the cut moves, the intro is not doubled
  s.packaging.introSeconds = 6;
  const longer = applyPackaging(once, packagingPlan(s, s.seasons[0].episodes[0]), make);
  assert.equal(longer.find((clip) => clip.id === 'c1')?.start, 6);
  assert.equal(longer.filter((clip) => clip.id === packId('intro')).length, 1);
});

test('manual packaging adds nothing; an empty cut still gets an intro and end card; recap clips come first', () => {
  const s = series();
  s.packaging = { introUrl: 'i.mp4', introSeconds: 2, endCardUrl: 'e.png', endCardSeconds: 2, mode: 'manual' };
  const list = cut();
  assert.deepEqual(applyPackaging(list, packagingPlan(s, s.seasons[0].episodes[0]), make), list);
  s.packaging.mode = 'final-cut';
  const empty = applyPackaging([], packagingPlan(s, s.seasons[0].episodes[0]), make);
  assert.deepEqual(empty.map((clip) => clip.id), [packId('intro'), packId('endcard')]);
  const withRecap = applyPackaging(cut(), packagingPlan(s, s.seasons[0].episodes[1]), make, { recapClips: [{ id: 'r1', trackId: 'video-1', start: 0, end: 3, duration: 3 }, { id: 'r2', trackId: 'video-1', start: 3, end: 5, duration: 2 }] });
  assert.deepEqual(withRecap.map((clip) => clip.id), [`${packId('recap')}:0`, `${packId('recap')}:1`, packId('intro'), 'c1', 'c2', packId('endcard')]);
  assert.equal(withRecap.find((clip) => clip.id === 'c1')?.start, 7);
});
