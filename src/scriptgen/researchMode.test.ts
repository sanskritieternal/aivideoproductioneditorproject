import test from 'node:test';
import assert from 'node:assert/strict';
import { approveBrief, createRun } from './brief.ts';
import { checkProject } from './checker/index.ts';
import { briefExample, EXAMPLE_KEYS, exampleFamilyOf } from './briefExamples.ts';
import { BRIEF_KEYS } from './brief.ts';
import { sourcesForBible } from './bible.ts';
import { unverifiedSourceCount } from './agentRoute.ts';
import { applyResearchMode, withResearch, defaultResearchMode, isSkippedResearch, researchIssues, researchModeOf, researchOf, researchToText, skipResearch, turnResearchOn } from './research.ts';
import { ctx, lib, niche } from './testRun.ts';
import { briefToText } from './brief.ts';

const cartoon = () => {
  let run = createRun('A robot gardener', 'Sanatan', 'step-by-step', lib);
  Object.assign(run.brief, { promise: 'p', audience: 'a', visualStyle: 'look', tone: 'warm', lengthSeconds: '120', productionFormat: 'short', aspectRatio: '9:16', narratorVoice: 'woman', cardNarration: 'on' });
  run = approveBrief(run, lib);
  return run;
};

test('the niche sets the first research mode: invented stories skip, factual niches research', () => {
  for (const id of ['Cartoon', 'Horror', 'Comedy', 'Anime', 'Music_Video', 'cartoon']) assert.equal(defaultResearchMode(id), 'none', id);
  for (const id of ['History_Archaeology', 'Science_Math_Space', 'General', 'Sanatan', 'My own niche', '']) assert.equal(defaultResearchMode(id), 'full', id);
  assert.equal(niche.id, 'Sanatan');
});

test('a film that already has research keeps its mode, whatever the niche says', () => {
  const run = cartoon();
  assert.equal(researchModeOf({ ...run, brief: { ...run.brief, niche: 'Cartoon' } }), 'none');
  const withFacts = { ...run, brief: { ...run.brief, niche: 'Cartoon' }, research: { question: 'q', sources: [{ id: 'S1', url: 'https://en.wikipedia.org/wiki/Kite', title: 't', type: 'reference', why: 'w', tags: '', checked: true }], facts: [], disputed: [], doNotClaim: [], terms: [], show: [], openItems: [] } };
  assert.equal(researchModeOf(withFacts), 'full');
  assert.equal(researchModeOf({ ...withFacts, researchMode: 'none' }), 'none');
});

test('skipping research approves step 2 with a short file that passes the research checks', () => {
  const run = skipResearch(cartoon());
  assert.ok(run.approved.includes(2));
  assert.equal(run.researchMode, 'none');
  assert.ok(isSkippedResearch(run.research));
  assert.deepEqual(researchIssues(researchOf(run), run.brief).filter((issue) => issue.level === 'error'), []);
  const text = researchToText(researchOf(run), run.name);
  const result = checkProject({ brief: briefToText(run.brief, run.defaulted), research: text }, ctx);
  const researchErrors = result.errors.filter((error: string) => error.startsWith('2_Research.md'));
  assert.deepEqual(researchErrors, []);
});

test('skipping needs the brief approved', () => {
  const run = createRun('A robot gardener', 'Sanatan', 'step-by-step', lib);
  assert.throws(() => skipResearch(run), /Approve the brief first/);
});

test('applyResearchMode skips only a film whose mode is none, and only once', () => {
  const none = { ...cartoon(), researchMode: 'none' as const };
  const skipped = applyResearchMode(none);
  assert.ok(skipped.approved.includes(2));
  const again = applyResearchMode(skipped);
  assert.deepEqual(again.approved, skipped.approved);
  const full = applyResearchMode({ ...cartoon(), researchMode: 'full' as const });
  assert.ok(!full.approved.includes(2));
  assert.equal(full.researchMode, 'full');
  // a film with no mode set follows its niche (Sanatan is a factual niche here)
  assert.ok(!applyResearchMode(cartoon()).approved.includes(2));
});

test('turning research on again removes the short file and reopens step 2', () => {
  const back = turnResearchOn(skipResearch(cartoon()));
  assert.equal(back.researchMode, 'full');
  assert.equal(back.research, null);
  assert.ok(!back.approved.includes(2));
  assert.ok(back.approved.includes(1));
});

test('every niche family has an example for every example field', () => {
  for (const niche of ['Cartoon', 'Horror', 'Comedy', 'Music_Video', 'Meditation', 'History_Archaeology', 'General', '']) {
    for (const key of EXAMPLE_KEYS) assert.ok(briefExample(key, niche).trim(), `${niche || '(empty)'} / ${key}`);
  }
  for (const key of EXAMPLE_KEYS) assert.ok(BRIEF_KEYS.includes(key), `${key} is a brief field`);
});

test('the example follows the niche', () => {
  assert.notEqual(briefExample('topic', 'Cartoon'), briefExample('topic', 'History_Archaeology'));
  assert.equal(briefExample('topic', 'Cartoon'), briefExample('topic', 'Anime'));
  assert.equal(exampleFamilyOf('My own niche'), 'factual');
  assert.equal(briefExample('narratorVoice', 'Cartoon'), '');
});

const unopened = () => withResearch(cartoon(), { question: 'q', sources: [{ id: 'S1', url: 'https://en.wikipedia.org/wiki/Kite', title: 'Kite page', type: 'reference', why: 'w', tags: 'kite', checked: false }],
  facts: [{ id: 'F1', fact: 'A kite is a tethered craft.', sources: ['S1'], confidence: 'medium', notes: '' }], disputed: [], doNotClaim: ['x'], terms: [], show: [], openItems: [] });

test('light research: an unopened link is a warning, not an error', () => {
  const run = unopened();
  const full = researchIssues(researchOf(run), run.brief, 'full');
  const light = researchIssues(researchOf(run), run.brief, 'light');
  assert.ok(full.some((issue) => issue.level === 'error' && /Open S1/.test(issue.text)));
  assert.ok(!light.some((issue) => issue.level === 'error'));
  assert.ok(light.some((issue) => issue.level === 'warning' && /not opened/.test(issue.text)));
});

test('light research: the bible lists unopened links, full research does not', () => {
  const run = unopened();
  assert.equal(sourcesForBible(researchOf(run), 'full').length, 0);
  assert.equal(sourcesForBible(researchOf(run), 'light').length, 1);
  assert.equal(sourcesForBible(researchOf(run)).length, 0);
});

test('light research: Run all does not wait for ticks', () => {
  const run = unopened();
  assert.equal(unverifiedSourceCount({ ...run, researchMode: 'full' }), 1);
  assert.equal(unverifiedSourceCount({ ...run, researchMode: 'light' }), 0);
});

test('light research does not skip step 2', () => {
  const run = applyResearchMode({ ...cartoon(), researchMode: 'light' as const });
  assert.ok(!run.approved.includes(2));
  assert.equal(run.researchMode, 'light');
});
