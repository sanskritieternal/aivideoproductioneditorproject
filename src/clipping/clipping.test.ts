import test from 'node:test';
import assert from 'node:assert/strict';
import { syntheticTalk, PLANTED } from './syntheticTalk.ts';
import { joinParts, planParts, tidyWords, wordsOfPart } from './transcriptParts.ts';
import { buildSentences, LONGEST_SENTENCE } from './sentences.ts';
import { buildClips, buildFindPrompt, buildMomentsPrompt, clipEdges, fitMoment, parseMoments, placeMoment, planWindows, resnapClips, trimClip, type Material, type ProposedMoment } from './moments.ts';
import { placeToClip, searchTranscript } from './findMoment.ts';
import { clipClock, localFileUrl, type ClipWord } from './clipTypes.ts';

const HOUR = 3600;
const LIMITS = { minSeconds: 15, maxSeconds: 90 };
const talk = syntheticTalk(HOUR);
const sentences = buildSentences(talk);
const material: Material = { words: talk, sentences, cuts: [], duration: HOUR };
const moment = (patch: Partial<ProposedMoment>): ProposedMoment => ({ start: 0, end: 30, opening: '', closing: '', score: 50, title: 't', reason: 'r', ...patch });

/** What a service would hear in one part: the words that are whole inside it, cut ones at the border, and small time errors. */
const hear = (words: ClipWord[], start: number, seconds: number, error = 0): ClipWord[] => words.filter((word) => word.end > start && word.start < start + seconds)
  .map((word, i) => ({ text: word.start < start || word.end > start + seconds ? `${word.text.slice(0, 2)}` : word.text, start: Math.max(0, word.start - start + (i % 3 - 1) * error), end: Math.min(seconds, word.end - start + (i % 3 - 1) * error) }));

const insideAWord = (time: number, words: ClipWord[]) => words.some((word) => time > word.start + 0.0005 && time < word.end - 0.0005);

test('an hour is cut into parts that share some seconds and cover everything', () => {
  const parts = planParts(HOUR);
  assert.equal(parts[0].start, 0);
  assert.equal(parts.at(-1)!.start + parts.at(-1)!.seconds, HOUR);
  parts.slice(1).forEach((part, i) => assert.equal(Math.round(parts[i].start + parts[i].seconds - part.start), 8));
  assert.ok(parts.length <= 13, `${parts.length} parts`);
  assert.deepEqual(planParts(40), [{ index: 0, start: 0, seconds: 40 }]);
  assert.equal(planParts(305).length, 1, 'no request for five extra seconds');
  assert.deepEqual(planParts(0), []);
});

test('the parts of an hour join to the same words, once each and at the right time, also with time errors at the borders', () => {
  const plan = planParts(HOUR);
  for (const error of [0, 0.12]) {
    const joined = joinParts(plan, plan.map((part) => hear(talk, part.start, part.seconds, error)), HOUR);
    assert.deepEqual(joined.map((word) => word.text), talk.map((word) => word.text), `error ${error}`);
    joined.forEach((word, i) => assert.ok(Math.abs(word.start - talk[i].start) < 0.3, `${word.text} at ${word.start}, said at ${talk[i].start}`));
    joined.slice(1).forEach((word, i) => assert.ok(joined[i].end <= word.start));
  }
});

test('parts join when the two sides heard different words, and when a part is silent', () => {
  const plan = planParts(560);
  assert.equal(plan.length, 2);
  const left = [{ text: 'hello', start: 290, end: 290.4 }, { text: 'there', start: 297.8, end: 298.2 }];
  const right = [{ text: 'hallow', start: 1, end: 1.3 }, { text: 'friend', start: 6.5, end: 7 }];
  assert.deepEqual(joinParts(plan, [left, right], 560).map((word) => word.text), ['hello', 'friend']);
  assert.deepEqual(joinParts(plan, [[], right], 560).map((word) => word.start), [293, 298.5]);
  assert.deepEqual(joinParts(plan, [left, undefined], 560).length, 2);
});

test('word times that cannot be right are spread over the part, and that is said', () => {
  const words = 'one two three four five six seven eight'.split(' ').map((text, i) => ({ text, start: i * 100, end: i * 100 + 50 }));
  const read = wordsOfPart({ transcript: 'one two three four five six seven eight', words }, 20);
  assert.equal(read.estimated, true);
  assert.equal(read.words.length, 8);
  assert.ok(read.words.at(-1)!.end <= 20);
  assert.equal(wordsOfPart({ transcript: 'only text here' }, 5).estimated, true);
  assert.equal(wordsOfPart({ words: words.map((word) => ({ ...word, start: 0, end: 0 })) }, 20).estimated, true, 'all at zero');
  assert.deepEqual(wordsOfPart({ transcript: '' }, 5), { words: [], estimated: false });
  assert.equal(wordsOfPart({ words: [{ text: 'a', start: 1, end: 2 }] }, 5).estimated, false);
});

test('overlapping and empty words come out one after the other', () => {
  const tidy = tidyWords([{ text: 'b', start: 1, end: 3 }, { text: 'a', start: 0, end: 2 }, { text: ' ', start: 4, end: 5 }, { text: 'c', start: 1, end: 1 }]);
  assert.deepEqual(tidy.map((word) => word.text), ['a', 'b', 'c']);
  tidy.slice(1).forEach((word, i) => assert.ok(tidy[i].end <= word.start && word.end > word.start));
});

test('sentences end at full stops (also the danda), long pauses and other speakers, not after "Dr." or before a small letter', () => {
  const say = (text: string, gap = 0.1) => { let at = 0; return text.split(' ').map((word) => { const entry = { text: word, start: at, end: at + 0.3 }; at += 0.3 + gap; return entry; }); };
  const texts = (words: ClipWord[]) => buildSentences(words).map((sentence) => sentence.text);
  assert.deepEqual(texts(say('We met Dr. Rao today. She said "yes!" Good.')), ['We met Dr. Rao today.', 'She said "yes!"', 'Good.']);
  assert.deepEqual(texts(say('He paid 3. of course not. Right')), ['He paid 3. of course not.', 'Right']);
  assert.deepEqual(texts(say('मैंने सब खो दिया। फिर शुरू किया।')), ['मैंने सब खो दिया।', 'फिर शुरू किया।']);
  const paused = say('no stops here and then more');
  paused.slice(3).forEach((word) => { word.start += 2; word.end += 2; });
  assert.deepEqual(texts(paused), ['no stops here', 'and then more']);
  assert.deepEqual(texts(say('yes no').map((word, i) => ({ ...word, speakerId: `s${i}` }))), ['yes', 'no']);
});

test('an hour without any full stop still has usable ends', () => {
  const bare = talk.map((word) => ({ ...word, text: word.text.replace('.', '').toLowerCase() }));
  const made = buildSentences(bare);
  assert.ok(Math.max(...made.map((sentence) => sentence.end - sentence.start)) <= LONGEST_SENTENCE);
  assert.equal(made.reduce((sum, sentence) => sum + sentence.last - sentence.first + 1, 0), bare.length);
});

test('windows overlap by more than the longest clip and hold every sentence', () => {
  const windows = planWindows(sentences);
  assert.ok(windows.length >= 4 && windows.length <= 5, `${windows.length} windows`);
  windows.slice(1).forEach((window, i) => assert.ok(windows[i].end - window.start >= 90));
  assert.equal(new Set(windows.flatMap((window) => window.lines.map((line) => line.start))).size, sentences.length);
  const prompt = buildMomentsPrompt(windows[1], { wish: 'the failure of the first shop', count: 4, ...LIMITS });
  assert.match(prompt, /The user asks for this: the failure/);
  assert.match(prompt, /\[\d+\.\d-\d+\.\d\] /);
  assert.ok(prompt.length < 40000, `${prompt.length} characters`);
  assert.match(buildFindPrompt(windows[0], 'a bell rings'), /Find the moment where: a bell rings/);
});

test('replies are read with text around them, clock times and missing fields; a reply without JSON is an error', () => {
  const read = parseMoments('Sure!\n```json\n{"moments":[{"start":"12:04","end":"1:00:01.5","score":140,"title":"  A \\n b "},{"start":3,"end":"9s"},null]}\n```');
  assert.deepEqual(read.map(({ start, end, score, title }) => ({ start, end, score, title })), [{ start: 724, end: 3601.5, score: 100, title: 'A b' }, { start: 3, end: 9, score: 50, title: '' }]);
  assert.deepEqual(parseMoments('[{"start":1,"end":2}]').length, 1);
  assert.deepEqual(parseMoments('{"moments":[]}'), []);
  assert.throws(() => parseMoments('I cannot do that.'), /could not be read/);
});

test('times that do not match the transcript are repaired from the quote, or the moment is dropped', () => {
  const said = talk.findIndex((word) => word.text === 'I' && word.start > PLANTED[0].at - 1);
  // The model is 200 s off, and wrote the quote without its capitals and stops.
  const repaired = placeMoment(moment({ start: 520, end: 560, opening: 'i lost everything in one', closing: 'plan for the second shop' }), talk, sentences)!;
  assert.equal(repaired.first, said);
  assert.equal(talk[repaired.last].text, 'shop.');
  // Only times: taken when a sentence is near, dropped when not.
  const near = sentences[40];
  assert.equal(placeMoment(moment({ start: near.start + 2, end: sentences[44].end - 1 }), talk, sentences)!.first, near.first);
  assert.equal(placeMoment(moment({ start: 5000, end: 5040, opening: 'words nobody ever said here' }), talk, sentences), null);
  assert.equal(placeMoment(moment({ start: NaN, end: NaN }), talk, sentences), null);
  assert.equal(placeMoment(moment({ start: 900, end: 700 }), talk, sentences), null);
});

test('an hour of proposals becomes ranked clips: 15 to 90 s, whole sentences, no overlap, no cut word', () => {
  const proposals: ProposedMoment[] = [
    moment({ start: PLANTED[0].at, end: PLANTED[0].at + 20, opening: 'I lost everything in one', closing: 'plan for the second shop.', score: 92, title: 'I lost everything' }),
    // The same moment again, from the neighbouring window.
    moment({ start: PLANTED[0].at + 1, end: PLANTED[0].at + 15, opening: 'I lost everything in one', closing: 'wrote down every mistake', score: 90 }),
    moment({ start: PLANTED[1].at, end: PLANTED[1].at + 3, opening: 'Nobody tells you this about', closing: 'this about rent', score: 88 }),
    moment({ start: 2000, end: 2200, score: 70 }),
    moment({ start: 9999, end: 10020, score: 99 }),
    moment({ start: 3598, end: 3599, score: 10 }),
    ...Array.from({ length: 40 }, (_, i) => moment({ start: i * 88 + 3.3, end: i * 88 + 40.7, score: (i * 37) % 60 })),
  ];
  const { clips, dropped } = buildClips(proposals, material, { ...LIMITS, count: 15 });
  assert.equal(clips.length, 15);
  assert.equal(clips[0].title, 'I lost everything');
  assert.ok(dropped.unmatched >= 1 && dropped.overlap >= 1);
  const starts = new Set(sentences.map((sentence) => sentence.first));
  const ends = new Set(sentences.map((sentence) => sentence.last));
  clips.forEach((clip, i) => {
    const seconds = clip.end - clip.start;
    assert.ok(seconds >= 15 && seconds <= 90, `${clip.title}: ${seconds}`);
    assert.ok(starts.has(clip.first) && ends.has(clip.last));
    assert.ok(!insideAWord(clip.start, talk) && !insideAWord(clip.end, talk));
    assert.ok(clip.start <= talk[clip.first].start && clip.end >= talk[clip.last].end);
    if (i) assert.ok(clips[i - 1].score >= clip.score);
    clips.slice(i + 1).forEach((other) => assert.ok(clip.end <= other.start || other.end <= clip.start, 'no overlap'));
  });
});

test('clips the user worked on stay in place and new ones go around them', () => {
  const kept = buildClips([moment({ start: 1000, end: 1040, score: 40 })], material, { ...LIMITS, count: 1 }).clips[0];
  const { clips } = buildClips([moment({ start: 1000, end: 1040, score: 95 }), moment({ start: 1100, end: 1140, score: 80 })], material, { ...LIMITS, count: 5, keep: [kept] });
  assert.equal(clips.length, 1);
  assert.ok(clips[0].start >= kept.end);
});

test('an end moves to a cut of the picture in the silence, never over a word', () => {
  const words = [{ text: 'before.', start: 0, end: 9 }, { text: 'One', start: 10, end: 10.5 }, { text: 'two.', start: 10.6, end: 11 }, { text: 'after', start: 12, end: 13 }];
  assert.deepEqual(clipEdges(words, 1, 2, [], 20), { start: 9.85, end: 11.35 });
  assert.deepEqual(clipEdges(words, 1, 2, [8.8, 9.4, 11.9], 20), { start: 9.4, end: 11.9 });
  assert.deepEqual(clipEdges(words, 1, 2, [8.95, 12.1], 20), { start: 9.85, end: 11.35 }, 'cuts inside other words are left alone');
  assert.deepEqual(clipEdges(words, 0, 3, [], 13.1), { start: 0, end: 13.1 });
});

test('a moment that cannot reach 15 s, or has nothing around it, is left out', () => {
  const words = syntheticTalk(24);
  const small: Material = { words, sentences: buildSentences(words), cuts: [], duration: 24 };
  assert.equal(fitMoment(small, 0, 2, LIMITS), null);
});

test('trimming goes by word and by sentence, stays between 15 and 90 s, and says why it stops', () => {
  let clip = buildClips([moment({ start: 1000, end: 1040 })], material, { ...LIMITS, count: 1 }).clips[0];
  const wordLess = trimClip(clip, { edge: 'end', by: 'word', direction: -1 }, material, LIMITS).clip;
  assert.equal(wordLess.last, clip.last - 1);
  assert.equal(wordLess.edited, true);
  // A sentence step from the middle of a sentence goes to the end of that sentence first.
  assert.equal(trimClip(wordLess, { edge: 'end', by: 'sentence', direction: 1 }, material, LIMITS).clip.last, clip.last);
  assert.ok(!insideAWord(wordLess.end, talk));
  let problem = '';
  for (let i = 0; i < 200 && !problem; i += 1) { const step = trimClip(clip, { edge: 'start', by: 'word', direction: 1 }, material, LIMITS); clip = step.clip; problem = step.problem ?? ''; }
  assert.match(problem, /at least 15 s/);
  assert.ok(clip.end - clip.start >= 15);
  problem = '';
  for (let i = 0; i < 200 && !problem; i += 1) { const step = trimClip(clip, { edge: 'end', by: 'sentence', direction: 1 }, material, LIMITS); clip = step.clip; problem = step.problem ?? ''; }
  assert.match(problem, /at most 90 s/);
  assert.match(trimClip({ ...clip, first: 0, last: 60 }, { edge: 'start', by: 'word', direction: -1 }, material, LIMITS).problem!, /no more words/);
});

test('cuts found later move only the clips the user has not trimmed', () => {
  const clip = buildClips([moment({ start: 1000, end: 1040 })], material, { ...LIMITS, count: 1 }).clips[0];
  const cut = talk[clip.last].end + 0.1;
  const [moved, left] = resnapClips([clip, { ...clip, edited: true }], { ...material, cuts: [cut] });
  assert.ok(Math.abs(moved.end - cut) < 0.002);
  assert.equal(left.end, clip.end);
});

test('the free search finds a planted moment in an hour, with other endings of the words, and finds nothing for other words', () => {
  const found = searchTranscript('he explains why he was losing everything in a week', sentences);
  assert.ok(found.length > 0);
  const rent = searchTranscript('nobody tells you about rents', sentences)[0];
  assert.match(rent.text, /about rent/);
  assert.match(searchTranscript('My father said no', sentences)[0].text, /^My father said no/);
  assert.deepEqual(searchTranscript('submarine volcano', sentences), []);
  assert.deepEqual(searchTranscript('  ', sentences), []);
  const clip = placeToClip(rent, material, LIMITS)!;
  assert.ok(clip.end - clip.start >= 15 && clip.origin === 'search');
});

test('clock times and file addresses', () => {
  assert.equal(clipClock(724.6), '12:04');
  assert.equal(clipClock(3729), '1:02:09');
  assert.equal(localFileUrl('F:\\my videos\\take #2?.mp4'), 'file:///F:/my%20videos/take%20%232%3F.mp4');
});
