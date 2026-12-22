import assert from 'node:assert/strict';
import test from 'node:test';
import { createRun, type RunLibrary } from './brief.ts';
import { bibleOf, defaultBible, withBible } from './bible.ts';
import { applyFix, fixAll, fixConfidence, fixFor, fixesFor, fixShotPrompt, fixSheet, fixTags, prepareFix } from './fixes.ts';
import { normalizeTags, researchOf, withResearch } from './research.ts';
import { startScript, withScript } from './script.ts';
import { emptyDraft, shotPlan, shotsOf, withShots } from './shots.ts';
import { DEFAULT_FRAME_RULES, type Run } from './types.ts';

const lib: RunLibrary = { niches: [], structures: [], styles: [], frameRules: DEFAULT_FRAME_RULES };

/** A run with one scene of two narrated shots, each with a written prompt. */
const runWithShots = (prompts: [string, string]): Run => {
  let run = createRun('Why kites fly', 'General', 'step-by-step', lib);
  Object.assign(run.brief, { lengthSeconds: '16', secondsPerShot: '8', productionFormat: 'explainer' });
  const script = startScript(run);
  const line = (text: string) => ({ speaker: 'NARRATOR (V.O.)', text });
  script.scenes = [{ chapter: 0, slugline: 'EXT. ROOFTOP - DAY', action: 'A kite rises.', environment: '', characters: [], facts: [], shots: 2, lines: [line('One.'), line('Two.')] }];
  run = withScript(run, script);
  const plan = shotPlan(run).filter((s) => s.kind === 'narrated');
  const drafts: Record<string, ReturnType<typeof emptyDraft>> = {};
  plan.forEach((s, i) => { drafts[s.key] = { ...emptyDraft(), prompt: prompts[i] ?? '' }; });
  return withShots(run, { ...shotsOf(run), drafts });
};
const words = (n: number): string => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');

test('each checker message gets the repair that fits it, and others get none', () => {
  assert.deepEqual(fixFor('S14-01: prompt has 41 words (max 40)'), { kind: 'prompt-length', target: 'S14-01', ai: true });
  assert.deepEqual(fixFor('5_Shots.md: S25-01: prompt says \'silhouettes\' with no limit phrase; add what it must not look like'), { kind: 'limit-phrase', target: 'S25-01', ai: true });
  assert.deepEqual(fixFor("3_Production_Bible.md §14: tag 'solar calendar' should be lowercase with no spaces (use a hyphen)"), { kind: 'tags', target: '', ai: false });
  assert.deepEqual(fixFor('F15 is rated high but rests on one source that is not primary; "medium" is the honest rating.'), { kind: 'confidence', target: 'F15', ai: false });
  assert.equal(fixFor('brief asks for 600s; the 40 shots add up to 320s'), null);
  assert.equal(fixesFor(["tag 'a b' should be lowercase with no spaces", "tag 'c d' should be lowercase with no spaces", 'S01-01: prompt has 45 words (max 40)']).length, 2);
});

test('tags get hyphens and lower case, in the research draft and in the repair', () => {
  assert.equal(normalizeTags('Solar Calendar, Tamil Nadu ,kite'), 'solar-calendar, tamil-nadu, kite');
  let run = createRun('t', 'General', 'step-by-step', lib);
  run = withResearch(run, { ...researchOf(run), sources: [{ id: 'S1', url: 'https://a.example', title: 't', type: 'reference', why: 'w', tags: 'solar calendar, kite', checked: true }] });
  const fixed = fixTags(run);
  assert.equal(fixed.changed, 1);
  assert.equal(researchOf(fixed.run).sources[0].tags, 'solar-calendar, kite');
  assert.equal(fixTags(fixed.run).changed, 0);
});

test('a high rating on one weak source becomes medium', () => {
  let run = createRun('t', 'General', 'step-by-step', lib);
  run = withResearch(run, { ...researchOf(run), facts: [{ id: 'F1', fact: 'f', sources: ['S1'], confidence: 'high', notes: '' }, { id: 'F2', fact: 'g', sources: ['S1'], confidence: 'canon', notes: '' }] });
  assert.equal(researchOf(fixConfidence(run, 'F1').run).facts[0].confidence, 'medium');
  assert.equal(fixConfidence(run, 'F2').changed, false);
});

test('a prompt over 40 words is replaced by the model\'s shorter one, and a bad answer changes nothing', async () => {
  const run = runWithShots([words(45), 'short prompt']);
  const key = shotPlan(run).filter((s) => s.kind === 'narrated')[0];
  const ok = await fixShotPrompt(async () => JSON.stringify({ prompt: words(30) }), run, key.label, 'prompt-length');
  assert.equal(shotsOf(ok).drafts[key.key].prompt.split(' ').length, 30);
  await assert.rejects(fixShotPrompt(async () => JSON.stringify({ prompt: words(44) }), run, key.label, 'prompt-length'), /still has 44 words/);
  await assert.rejects(fixShotPrompt(async () => 'not json', run, key.label, 'prompt-length'), /no new prompt/);
  assert.equal(shotsOf(run).drafts[key.key].prompt.split(' ').length, 45);
});

test('a limit phrase is required in the model\'s answer for an unseen figure', async () => {
  const run = runWithShots(['silhouettes on a rooftop at dusk', 'x']);
  const label = shotPlan(run).filter((s) => s.kind === 'narrated')[0].label;
  const ok = await fixShotPrompt(async () => JSON.stringify({ prompt: 'silhouettes on a rooftop at dusk, no faces visible' }), run, label, 'limit-phrase');
  assert.ok(Object.values(shotsOf(ok).drafts).some((d) => /no faces visible/.test(d.prompt)));
  await assert.rejects(fixShotPrompt(async () => JSON.stringify({ prompt: 'silhouettes on a roof' }), run, label, 'limit-phrase'), /no limit phrase/);
});

test('Fix all does the repairs that need no model first, then asks for each prompt, and stops at the first failure', async () => {
  let run = runWithShots([words(45), words(46)]);
  run = withResearch(run, { ...researchOf(run), sources: [{ id: 'S1', url: 'https://a.example', title: 't', type: 'reference', why: 'w', tags: 'big tag', checked: true }] });
  const labels = shotPlan(run).filter((s) => s.kind === 'narrated').map((s) => s.label);
  const texts = [`${labels[0]}: prompt has 45 words (max 40)`, `${labels[1]}: prompt has 46 words (max 40)`, "3_Production_Bible.md §14: tag 'big tag' should be lowercase with no spaces (use a hyphen)"];
  let asks = 0;
  const all = await fixAll(async () => { asks += 1; return JSON.stringify({ prompt: words(20) }); }, run, texts);
  assert.equal(all.failure, null);
  assert.equal(asks, 2);
  assert.equal(all.notes.length, 3);
  assert.match(all.notes[0], /Tags/);
  assert.equal(researchOf(all.run).sources[0].tags, 'big-tag');
  let calls = 0;
  const stopped = await fixAll(async () => { calls += 1; if (calls === 2) throw new Error('model down'); return JSON.stringify({ prompt: words(20) }); }, run, texts);
  assert.equal(stopped.failure, 'model down');
  assert.equal(stopped.notes.length, 2);
  await assert.rejects(applyFix(null, run, { kind: 'prompt-length', target: labels[0], ai: true }), /not ready/);
});

test('a silent character in many shots gets voice notes and speech style that say it is silent, and a spoken sheet is left alone', () => {
  let run = createRun('t', 'General', 'step-by-step', lib);
  const bible = defaultBible(run);
  bible.characters.push({ id: 'CH-MAKER', fields: { id: 'CH-MAKER', name: 'Maker', description: 'A craftsman.' } });
  bible.characters.push({ id: 'CH-VOICE', fields: { id: 'CH-VOICE', name: 'Voice', voiceNotes: 'Woman, bright', speechStyle: 'quick' } });
  run = withBible(run, bible);
  assert.deepEqual(fixFor('3_Production_Bible.md §7: CH-MAKER appears in 55 shots but its sheet is missing: voiceNotes, speechStyle'), { kind: 'sheet', target: 'CH-MAKER', ai: false });
  const fixed = fixSheet(run, 'CH-MAKER');
  assert.equal(fixed.changed, true);
  const maker = bibleOf(fixed.run).characters.find((c) => c.id === 'CH-MAKER')!;
  assert.equal(maker.fields.voiceNotes, 'Silent; never speaks.');
  assert.equal(maker.fields.speechStyle, 'silent, gestures only');
  assert.equal(fixSheet(run, 'CH-VOICE').changed, false);
  assert.equal(fixSheet(fixed.run, 'CH-MAKER').changed, false);
});

test('a repair made while other work changed is put on the newest run, and keeps that work (GEN-087)', async () => {
  const started = runWithShots([words(45), 'short prompt']);
  const [first, second] = shotPlan(started).filter((s) => s.kind === 'narrated');
  // The model is asked about `started`. While it works, the second shot's prompt is edited and a research note is added.
  const step = await prepareFix(async () => JSON.stringify({ prompt: words(30) }), started, { kind: 'prompt-length', target: first.label, ai: true });
  const shotsNow = shotsOf(started);
  const newest = withShots(started, { ...shotsNow, drafts: { ...shotsNow.drafts, [second.key]: { ...shotsNow.drafts[second.key], prompt: 'edited while the model worked' } } });
  const made = step(newest);
  assert.equal(shotsOf(made.run).drafts[first.key].prompt.split(' ').length, 30);
  assert.equal(shotsOf(made.run).drafts[second.key].prompt, 'edited while the model worked');
  // The old way put the answer on `started` and lost the edit.
  assert.equal(shotsOf(step(started).run).drafts[second.key].prompt, 'short prompt');
  assert.match(made.note, /Repaired the prompt/);
});

test('a repair for a shot that is gone says so and changes nothing; fixAll replays on a newer run and skips what no longer applies', async () => {
  const started = runWithShots([words(45), words(46)]);
  const [first, second] = shotPlan(started).filter((s) => s.kind === 'narrated');
  const step = await prepareFix(async () => JSON.stringify({ prompt: words(30) }), started, { kind: 'prompt-length', target: first.label, ai: true });
  const shots = shotsOf(started);
  const { [first.key]: _gone, ...rest } = shots.drafts;
  const without = withShots(started, { ...shots, drafts: rest });
  assert.throws(() => step(without), /no picture prompt to repair any more/);
  const texts = [`${first.label}: prompt has 45 words (max 40)`, `${second.label}: prompt has 46 words (max 40)`];
  const all = await fixAll(async () => JSON.stringify({ prompt: words(20) }), started, texts);
  assert.equal(all.failure, null);
  const replayed = all.replay(without);
  assert.equal(shotsOf(replayed).drafts[second.key].prompt.split(' ').length, 20);
  assert.equal(shotsOf(replayed).drafts[first.key], undefined);
  // On the run it started from, the replay gives the same run as the direct result.
  assert.deepEqual(shotsOf(all.replay(started)).drafts, shotsOf(all.run).drafts);
});
