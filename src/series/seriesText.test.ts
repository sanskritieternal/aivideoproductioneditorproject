// IMP-01, IMP-02 and the text-model answers of ADD-05. No model is called: the answers are written here.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { ShotPrompt, StoryBible } from '../types';
import { AFTER_STEPS } from './afterFilming.ts';
import { checkIsFor, checkPassed, checkPrompt, checkScript } from './scriptChecklist.ts';
import { problemToRequest, readReview, reviewCut, reviewScript, reviewStoryboard, saveReview } from './reviews.ts';
import { buildScenePrompt, withoutPictureParameters } from './scenePrompt.ts';
import { askBreaks, askReport, numberedStory, readIdeaPlan, readParts, scriptPrompt } from './seriesAi.ts';
import { newEpisode, newMember, newSeason, newSeries } from './series.ts';
import { findQuote, hasName, matchName, readJson } from './textMatch.ts';

const HINDI = `INT. मिठाई की दुकान - रात

मीरा
"तुमने मेरी माँ का हार क्यों बेचा?"

राजेश मुड़ता है। उसके हाथ में वही हार है।

राजेश
“मैंने नहीं बेचा। तुम्हारी माँ ने मुझे दिया था।”

दरवाज़ा खुलता है। माँ वहाँ खड़ी है, ज़िंदा।

मीरा
"आप... आप तो मर चुकी थीं?"`;
const answer = (value: unknown) => async () => `\`\`\`json\n${JSON.stringify(value)}\n\`\`\``;

test('a Hindi script: the model judges, and each result shows the real line', async () => {
  const check = await checkScript(HINDI, answer({
    hook: { found: true, quote: 'तुमने मेरी माँ का हार क्यों बेचा?', why: 'A theft in the family is named at once.' },
    turn: { found: true, quote: '"मैंने नहीं बेचा।   तुम्हारी माँ ने मुझे दिया था।"', why: 'The blame falls away.' },
    cliffhanger: { found: true, quote: 'You were dead?', why: 'She is alive.' },
  }));
  assert.deepEqual(check.items.map((item) => item.state), ['yes', 'yes', 'unproven']);
  assert.ok(HINDI.includes(check.items[0].quote!));
  assert.ok(HINDI.includes(check.items[1].quote!));
  assert.equal(check.items[2].quote, undefined);
  assert.equal(checkPassed(check, HINDI, 'hook'), true);
  assert.equal(checkPassed(check, HINDI, 'cliffhanger'), false);
  assert.equal(checkIsFor(check, `${HINDI} नया`), false, 'a changed script needs a new check');
  assert.ok(checkPrompt(HINDI).includes(HINDI));
});

test('English trigger words prove nothing without the model, and a no stays a no', async () => {
  const check = await checkScript('SLAP! blood! reveal at exactly 40 seconds. freeze?', answer({ hook: { found: false, quote: 'SLAP! blood!', why: 'Nothing is at stake.' }, turn: {}, cliffhanger: null }));
  assert.deepEqual(check.items.map((item) => item.state), ['no', 'no', 'no']);
  assert.ok(check.items.every((item) => !item.quote));
  await assert.rejects(checkScript('text', async () => 'I cannot do that'), /did not answer in the form/);
  await assert.rejects(checkScript('  ', answer({})), /Write the script first/);
});

test('quotes: other quotation marks and spaces still match; short or changed quotes do not', () => {
  assert.equal(findQuote('She said:  “Do not   go home.” Then left.', '"do not go home."'), 'Do not   go home.');
  assert.equal(findQuote('She said go.', 'go'), null);
  assert.equal(findQuote('She said do not go.', 'She said go now'), null);
  assert.ok(hasName('मीरा हँसती है', 'मीरा'));
  assert.ok(!hasName('मीराबाई हँसती है', 'मीरा'));
  assert.ok(!hasName('Meeraben laughs', 'Meera'));
  assert.equal(matchName('Ram Kumar', [{ name: 'Ram' }, { name: 'Ram Kumar' }])!.name, 'Ram Kumar');
  assert.deepEqual(readJson('Here: {"a":1} done'), { a: 1 });
});

test('IMP-01: the video prompt has the scene the user wrote, no invented rain or tears and no Midjourney parameters', () => {
  const preset = 'power office, rainy night skyline, mahogany desk --ar 9:16 --v 7 --style raw --quality 5';
  assert.equal(withoutPictureParameters(preset), 'power office, rainy night skyline, mahogany desk');
  assert.equal(withoutPictureParameters('a dog --no rain, tears --ar 1:1'), 'a dog');
  assert.equal(withoutPictureParameters('He waits -- then leaves'), 'He waits -- then leaves');
  const prompts = ['kling-v3-pro', 'veo-3.1', 'seedance-2', 'wan-v27-t2v-fal', 'hailuo-2'].map((modelId) => {
    const prompt = buildScenePrompt({ modelId, character: 'Asha, a baker in a yellow apron', action: 'Asha laughs and throws flour at her brother --ar 9:16 --v 7', place: 'a sunny bakery', mood: 'playful', focalLength: '48mm' });
    assert.ok(prompt.includes('throws flour') && prompt.includes('sunny bakery') && prompt.includes('playful'), `${modelId}: ${prompt}`);
    assert.doesNotMatch(prompt, /rain|tear|street lamp|sorrow|--ar|--v|--style|--quality/i, `${modelId}: ${prompt}`);
    return prompt;
  });
  assert.ok(new Set(prompts).size > 1, 'the chosen model shapes the prompt');
  assert.match(buildScenePrompt({ modelId: 'kling-v3-pro', character: '', action: 'She stands in the rain with tears' }), /rain with tears/);
  assert.equal(buildScenePrompt({ modelId: 'kling', character: '', action: '' }), '');
});

const story = Array.from({ length: 12 }, (_, n) => `Paragraph ${n + 1}. Something happens to Meera in the shop.`).join('\n\n');
const withStory = () => newSeries('S', { source: { name: 's.epub', kind: 'story', words: 100, text: story } });

test('novel report: risks keep only quotes that are in the book', async () => {
  const report = await askReport(withStory(), answer({ suits: 'partly', why: 'Much happens in thoughts.', episodes: 24, strengths: ['Clear goal'], risks: [{ risk: 'Many places', fix: 'Use one shop', quote: 'Paragraph 3. Something happens to Meera' }, { risk: 'Slow', fix: 'Cut', quote: 'This is not in the book at all' }] }), 'now');
  assert.equal(report.episodes, 24);
  assert.equal(report.risks[0].quote, 'Paragraph 3. Something happens to Meera');
  assert.equal('quote' in report.risks[1], false);
});

test('episode breaks from the model: only paragraphs that exist, in order, first one at the start', async () => {
  const result = await askBreaks(withStory(), 3, answer({ episodes: [{ startsAt: 7, title: 'B' }, { startsAt: 2, title: 'A', openSecrets: ['who'] }, { startsAt: 99, title: 'X' }, { startsAt: 7, title: 'again' }] }));
  assert.deepEqual(result.starts, [0, 6]);
  assert.deepEqual(result.plans.map((plan) => plan.title), ['A', 'B']);
  await assert.rejects(askBreaks(withStory(), 3, answer({ episodes: [] })), /no episode breaks/);
});

test('a long book is shortened to the budget and says so', () => {
  const long = Array.from({ length: 400 }, () => 'word '.repeat(200)).join('\n\n');
  const sent = numberedStory(long, 40_000);
  assert.ok(sent.shortened && sent.text.length <= 40_000 && sent.sent > 300);
  assert.equal(numberedStory(story).shortened, false);
});

test('the script question carries the cast, the episode before and the genre notes', () => {
  const meera = { ...newMember('character', 'Meera'), description: 'oval face', facts: 'She owns the shop.' };
  const series = newSeries('S', { genreId: 'revenge', cast: [meera], seasons: [newSeason(1, [newEpisode({ id: 'a', cliffhanger: 'Who has the key?' }), newEpisode({ id: 'b', hook: 'The key turns.' })])] });
  const prompt = scriptPrompt(series, 'b');
  for (const words of ['oval face', 'She owns the shop.', 'Who has the key?', 'The key turns.', 'Hindi, in Devanagari', 'Genre: Revenge']) assert.ok(prompt.includes(words), words);
  assert.throws(() => readParts('{"hook":"a"}'), /all three parts/);
  assert.equal(readIdeaPlan('{"episodes":[{"title":"A","hook":"h"},{}]}').length, 1);
});

const bible = { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '', productionFormat: 'microdrama' } as StoryBible;

test('reviews: every problem has level, place, evidence, effect and fix', () => {
  const series = newSeries('S', { cast: [newMember('character', 'Meera')] });
  const problems = [
    ...reviewScript(series, newEpisode({ script: 'word '.repeat(600) })), ...reviewScript(series, newEpisode()),
    ...reviewStoryboard(series, { ...bible, productionFormat: undefined }, [{ shot: 1, prompt: '', description: '' }] as ShotPrompt[]),
    ...reviewCut(series, bible, [{ shot: 1, prompt: 'a', description: '', videoUrl: 'a.mp4', videoReviews: [{ videoUrl: 'a.mp4', verdict: 'reshoot', summary: 'Six fingers.', issues: [], score: 3 }] }, { shot: 2, prompt: 'b', description: '' }] as unknown as ShotPrompt[]),
  ];
  assert.ok(problems.length >= 8);
  for (const entry of problems) for (const field of ['level', 'place', 'evidence', 'effect', 'fix'] as const) assert.ok(entry[field], `${field}: ${JSON.stringify(entry)}`);
  assert.ok(problems.some((entry) => entry.evidence.includes('Six fingers')));
});

test('a review by the text model: a quote that is not in the text is not evidence', () => {
  const problems = readReview('Meera opens the safe with a key she lost in scene one.', JSON.stringify({ problems: [{ level: 'small', place: 'Scene 2', quote: 'with a key she lost', effect: 'Confusing', fix: 'Show her finding it', shot: 9 }, { level: 'must', place: 'Scene 3', quote: 'He flies away', effect: 'x', fix: 'y' }] }), []);
  assert.deepEqual(problems.map((entry) => [entry.level, entry.evidence, Boolean(entry.quoteMissing), entry.shot]), [['must', '', true, undefined], ['small', 'with a key she lost', false, undefined]]);
  const episode = saveReview(saveReview(newEpisode(), { kind: 'script', by: 'model', at: '1', problems }), { kind: 'script', by: 'model', at: '2', problems: [] });
  assert.deepEqual(episode.reviews!.map((review) => review.at), ['2']);
  assert.equal(problemToRequest(problems[1], 'Episode 1').evidence, 'with a key she lost');
});

test('steps after filming are data: lip sync runs here, the others open their page', () => {
  assert.deepEqual(AFTER_STEPS.map((step) => [step.id, step.run ?? step.opens?.page]), [['lip-sync', 'lip-sync'], ['character-swap', 'AVATAR'], ['clipping', 'AI_CLIPPING']]);
});
