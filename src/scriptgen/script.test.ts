import test from 'node:test';
import assert from 'node:assert/strict';
import { approveBible, defaultBible, reopenBible, withBible } from './bible.ts';
import { approveBrief, createRun, reopenBrief, type RunLibrary } from './brief.ts';
import { approveResearch, reopenResearch, withResearch } from './research.ts';
import {
  approveScript, budgetFor, buildChapterPrompt, buildPlanPrompt, cardShotCount, chapterBeatIndexes, chapterJsonSchema, defaultGrowth, chapterShotTotal, draftChapterWithAi, draftPlanWithAi, frameApplies,
  mergeAiChapter, mergeAiPlan, normalizeSlugline, planJsonSchema, reopenScript, sceneCards, scriptIssues, scriptOf, scriptToText, startScript, withChapters, withScript,
} from './script.ts';
import { DEFAULT_FRAME_RULES, type Beat, type Niche, type Run, type Script, type Structure } from './types.ts';

const stamp = { origin: 'import' as const, edited: false, createdAt: '', updatedAt: '' };
const beat = (name: string, min: number, max: number, card: Beat['card'], chapters: Beat['chapters'] = '1'): Beat => ({ name, shareMin: min, shareMax: max, chapters, card, mustDo: `${name} must do` });
const structure: Structure = { ...stamp, id: 'Story_Arc', name: 'Story arc', description: '', alsoSuggestedFor: [], beats: [
  beat('Hook', 4, 6, 'none'), beat('Promise', 6, 8, 'title'), beat('Rising story', 40, 50, 'banner', '1+'), beat('Close', 5, 7, 'end')] };
const niche: Niche = { ...stamp, id: 'Sanatan', name: 'Sanatan', defaultStructureId: 'Story_Arc', sections: { useWhen: [], must: ['Be reverent.'], never: [], research: [], bible: [], scriptAndShots: ['Open on the question.'], disclaimers: [], stopAndAsk: [], checklist: [] } };
const lib: RunLibrary = { niches: [niche], structures: [structure], styles: [], frameRules: DEFAULT_FRAME_RULES };

/** A run with the brief, research and bible approved: the state the script starts from. */
const readyRun = (length = '120'): Run => {
  let run = createRun('Why kites fly', 'Sanatan', 'step-by-step', lib);
  Object.assign(run.brief, { promise: 'p', audience: 'a', visualStyle: 'look', tone: 'warm', lengthSeconds: length, productionFormat: 'short', aspectRatio: '9:16', narratorVoice: 'woman' });
  run = approveBrief(run, lib);
  run = withResearch(run, { question: 'q', sources: [{ id: 'S1', url: 'https://en.wikipedia.org/wiki/Kite', title: 'Kite page', type: 'reference', why: 'w', tags: '', checked: true }],
    facts: [{ id: 'F1', fact: 'The Sun enters Makara.', sources: ['S1'], confidence: 'medium', notes: '' }, { id: 'F2', fact: 'Kites fly on the wind.', sources: ['S1'], confidence: 'medium', notes: '' }], disputed: [], doNotClaim: [], terms: [], show: [], openItems: [] });
  run = approveResearch(run);
  const bible = defaultBible(run);
  bible.places = [{ id: 'ENV-ROOFTOP', name: 'Rooftop', description: 'd', prompt: 'p', timeOfDay: 'day' }, { id: 'ENV-GHAT', name: 'Ghat', description: 'd', prompt: 'p', timeOfDay: 'day' }];
  bible.characters.push({ id: 'CH-MEERA', fields: { id: 'CH-MEERA', name: 'Meera', voiceNotes: 'Girl, bright' } });
  bible.props = [{ id: 'PROP-KITE', type: 'prop', name: 'The Kite', description: 'd', prompt: 'p', propStatePrompt: '', brandingColorNotes: '', brandingApplicationPrompt: '' }];
  bible.basics.title = 'Why Kites Fly';
  run = approveBible(withBible(run, bible));
  return run;
};

const scene = (chapter: number, slugline: string, extra: Partial<Script['scenes'][number]> = {}) => ({ chapter, slugline, action: 'Meera looks up.', environment: 'ENV-ROOFTOP', characters: ['CH-MEERA'], facts: ['F1'], shots: 1, lines: [{ speaker: 'NARRATOR (V.O.)', text: 'The kites fly.' }], ...extra });

test('the structure decides the chapters: one per beat, more for the growing beat, one for no structure', () => {
  assert.deepEqual(chapterBeatIndexes(structure.beats, 0), [0, 1, 2, 3]);
  assert.deepEqual(chapterBeatIndexes(structure.beats, 2), [0, 1, 2, 2, 2, 3]);
  assert.deepEqual(chapterBeatIndexes([], 3), [-1]);
  const run = readyRun('600');
  assert.equal(defaultGrowth(run), 2, 'a 75-shot film: six chapters of about 12 shots, four beats, so two more');
  assert.equal(defaultGrowth(readyRun('120')), 0, 'a 15-shot film needs no more chapters');
  assert.equal(frameApplies(readyRun('64')), false, 'a film under 90 seconds has no frame');
  assert.equal(frameApplies(run), true);
});

test('the shot budget: the cards the frame asks for come off the total and the rest is shared by the beats\' shares', () => {
  const run = readyRun('120');
  const script = startScript(run);
  const budget = budgetFor(run, script);
  assert.equal(budget.total, 15);
  assert.equal(budget.cards, 3, 'a title card, one banner for the single growing chapter, an end card');
  assert.equal(budget.narrated, 12);
  assert.equal(budget.perChapter.length, 4);
  assert.equal(budget.perChapter.reduce((a, b) => a + b, 0), 12);
  assert.ok(budget.perChapter.every((n) => n >= 1));
  assert.ok(budget.perChapter[2] > budget.perChapter[0], 'the rising story takes the biggest share');
  const grown = withChapters(script, run, 2);
  assert.equal(budgetFor(run, grown).cards, 1 + 3 + 1, 'a banner for every chapter of the growing beat');
  assert.equal(budgetFor(run, grown).perChapter.reduce((a, b) => a + b, 0), budgetFor(run, grown).narrated);
  const short = readyRun('64');
  assert.deepEqual(budgetFor(short, startScript(short)), { total: 8, cards: 0, narrated: 8, perChapter: budgetFor(short, startScript(short)).perChapter });
  assert.equal(budgetFor(short, startScript(short)).perChapter.reduce((a, b) => a + b, 0), 8);
  assert.equal(cardShotCount({ secondsPerShot: '8' }, 'title'), 1);
  assert.equal(cardShotCount({ secondsPerShot: '8', titleCardSeconds: '16' }, 'title'), 2);
});

test('changing the growing chapters keeps the chapters you wrote and moves their scenes with them', () => {
  const run = readyRun('120');
  let script = startScript(run);
  script.chapters[2] = { ...script.chapters[2], title: 'The Rope and the Nest' };
  script.chapters[3] = { ...script.chapters[3], title: 'Good Morning' };
  script.scenes = [scene(2, 'EXT. ROOFTOP - DAWN'), scene(3, 'EXT. GHAT - DAY')];
  script = withChapters(script, run, 2);
  assert.deepEqual(script.chapters.map((c) => [c.beat, c.title]), [['Hook', ''], ['Promise', ''], ['Rising story', 'The Rope and the Nest'], ['Rising story', ''], ['Rising story', ''], ['Close', 'Good Morning']]);
  assert.deepEqual(script.scenes.map((s) => s.chapter), [2, 5], 'the scenes follow their chapters');
  script = withChapters(script, run, 0);
  assert.equal(script.chapters.length, 4);
  assert.deepEqual(script.scenes.map((s) => s.chapter), [2, 3]);
  assert.equal(script.approved, false);
});

test('the cards: the title card on the Promise chapter, a banner on each chapter of the growing beat, the end card on the last scene', () => {
  const run = readyRun('120');
  const script = { ...startScript(run), scenes: [scene(0, 'EXT. ROOFTOP - DAWN'), scene(1, 'EXT. ROOFTOP - DAY'), scene(2, 'EXT. GHAT - DAY'), scene(3, 'EXT. ROOFTOP - SUNSET')] };
  script.chapters[2].title = 'The Rope';
  const cards = sceneCards(run, script).map((list) => list.map((c) => c.kind));
  assert.deepEqual(cards, [[], ['title'], ['chapter'], ['end']]);
  assert.equal(sceneCards(run, script)[1][0].text, 'Why Kites Fly');
  const noFrame = readyRun('64');
  assert.deepEqual(sceneCards(noFrame, { ...startScript(noFrame), scenes: [scene(0, 'EXT. A - DAY')] }), [[]]);
});

test('4_Script.txt: sluglines, action with the card note, spoken cards before the scene\'s own narration, no markdown', () => {
  const run = readyRun('120');
  const script: Script = { ...startScript(run), titlePreview: 'A child asks why the sky is full of kites.', scenes: [
    scene(0, 'EXT. ROOFTOP - DAWN', { lines: [{ speaker: 'NARRATOR (V.O.)', text: 'Why do kites fill the sky?' }] }),
    scene(1, 'EXT. ROOFTOP - DAY', { action: 'Meera runs\nwith the kite.', lines: [{ speaker: 'MEERA', text: 'Look at it fly!' }] }),
    scene(2, 'EXT. GHAT - DAY'), scene(3, 'EXT. ROOFTOP - SUNSET')] };
  script.chapters[2] = { ...script.chapters[2], title: 'The Rope', preview: 'Meera learns to hold the string.' };
  const text = scriptToText(withScript(run, script));
  assert.match(text, /^EXT\. ROOFTOP - DAWN\n\nMeera looks up\.\n\nNARRATOR \(V\.O\.\)\nWhy do kites fill the sky\?\n\nEXT\. ROOFTOP - DAY\n\nTitle card: "Why Kites Fly"\. Meera runs with the kite\.\n\nNARRATOR \(V\.O\.\)\nWhy Kites Fly\. A child asks why the sky is full of kites\.\n\nMEERA\nLook at it fly!\n/);
  assert.match(text, /Chapter banner: "The Rope"\. Meera looks up\.\n\nNARRATOR \(V\.O\.\)\nThe Rope\. Meera learns to hold the string\.\n\nNARRATOR \(V\.O\.\)\nThe kites fly\./);
  assert.match(text, /End card: calm, clear space, no text\./);
  assert.doesNotMatch(text, /[#*`]|\n\n\n/);
  const silent = scriptToText(withScript({ ...run, brief: { ...run.brief, cardNarration: 'off' } }, script));
  assert.doesNotMatch(silent, /A child asks why/);
  assert.match(silent, /Title card: "Why Kites Fly"\./);
});

test('the screen reports a slugline that is not one, an unknown place or code, too many shots, a speaker who is not in the bible, a narration that is too long, and a plan that is off', () => {
  const run = readyRun('120');
  const script: Script = { ...startScript(run), scenes: [
    scene(0, 'ROOFTOP DAWN'), scene(0, 'EXT. ' + 'X'.repeat(90)), scene(1, 'EXT. ROOFTOP - DAY', { environment: 'ENV-NOWHERE', characters: ['CH-GHOST'], shots: 5 }),
    scene(1, 'EXT. ROOFTOP - DAY', { environment: '' }), scene(2, 'EXT. GHAT - DAY', { facts: ['F9'], lines: [{ speaker: 'STRANGER', text: 'word '.repeat(60) }] }), scene(9, 'EXT. A - DAY'),
  ] };
  const issues = scriptIssues(withScript(run, script)).map((i) => `${i.level}: ${i.text}`);
  const has = (re: RegExp) => assert.ok(issues.some((i) => re.test(i)), re.toString() + '\n' + issues.join('\n'));
  has(/error: Scene 1: the slugline must start with INT\./);
  has(/error: Scene 2: the slugline is 95 characters/);
  has(/error: Scene 3: ENV-NOWHERE is not a place in the bible/);
  has(/error: Scene 3: CH-GHOST is not a character or prop in the bible/);
  has(/error: Scene 3: it must take 1 to 3 shots/);
  has(/error: Scene 4: choose its place/);
  has(/warning: Scene 5 cites F9, which is not in the research/);
  has(/warning: Scene 5: the speaker "STRANGER" is not a character in the bible/);
  has(/warning: Scene 5: the narration needs about 24 s but the scene has 8 s/);
  has(/error: Scene 6 belongs to a chapter that does not exist/);
  has(/error: Chapter 4 has no scene yet/);
  has(/warning: The scenes take/);
  const clean: Script = { ...startScript(run), scenes: [] };
  assert.ok(scriptIssues(withScript(run, clean)).some((i) => i.text === 'The script has no scenes yet.'));
});

test('a slugline is normalised to the generator\'s form or refused', () => {
  assert.equal(normalizeSlugline('ext. old city rooftop – dawn'), 'EXT. OLD CITY ROOFTOP - DAWN');
  assert.equal(normalizeSlugline('INT./EXT.   KITCHEN   -  DAY'), 'INT./EXT. KITCHEN - DAY');
  assert.equal(normalizeSlugline('i/e. car - night'), 'I/E. CAR - NIGHT');
  for (const bad of ['ROOFTOP - DAWN', 'EXT.', 'EXT. ' + 'X'.repeat(90), '']) assert.equal(normalizeSlugline(bad), null, bad);
});

test('the niche checklist is in the plan and chapter prompts (audit C-010)', () => {
  const withList: Niche = { ...niche, sections: { ...niche.sections, checklist: ['Every chapter names one concrete place.'] } };
  const run = readyRun('120');
  const script = startScript(run);
  assert.match(buildPlanPrompt(run, script, { niche: withList }), /Check each of these before you answer:\r?\n- Every chapter names one concrete place\./);
  assert.doesNotMatch(buildPlanPrompt(run, script, { niche }), /Check each of these before you answer/);
});

test('the prompts carry the brief, the niche rules, the references, the facts, the budget and the allowed forms', () => {
  const run = readyRun('120');
  const script = startScript(run);
  const plan = buildPlanPrompt(run, script, { niche });
  assert.match(plan, /Write exactly 4 chapters/);
  assert.match(plan, /1\. Hook \(\d+ narrated shots\); 2\. Promise/);
  assert.match(plan, /15 shots in all: 3 cards and 12 narrated shots/);
  assert.match(plan, /NOT the beat's name/);
  assert.deepEqual((planJsonSchema() as any).required, ['titlePreview', 'chapters']);
  const withTitles = { ...script, chapters: script.chapters.map((c, i) => ({ ...c, title: `T${i}`, summary: `S${i}` })), scenes: [scene(0, 'EXT. ROOFTOP - DAWN')] };
  const chapter = buildChapterPrompt(withScript(run, withTitles), withTitles, 1, { niche });
  assert.match(chapter, /Write chapter 2: "T1" — S1/);
  assert.match(chapter, /Places \(use these codes\): ENV-ROOFTOP = Rooftop; ENV-GHAT = Ghat/);
  assert.match(chapter, /CH-MEERA = Meera \[Girl\]/);
  assert.match(chapter, /F1: The Sun enters Makara/);
  assert.match(chapter, /Open on the question/);
  assert.match(chapter, /opens with a title card, which the app adds; do not write it/);
  assert.match(chapter, /continue, do not repeat/);
  assert.match(chapter, /about 20 words per shot \(English\)/);
  assert.match(buildChapterPrompt(withScript(run, withTitles), withTitles, 0, { niche: null }), /start on the hook/);
  assert.ok((chapterJsonSchema() as any).properties.scenes.items.properties.lines);
});

test('the plan answer fills the chapter slots, never adds chapters, and drops "Chapter N:" from titles', () => {
  const run = readyRun('120');
  const script = startScript(run);
  const answer = { titlePreview: 'A child asks why.', chapters: [{ title: 'Chapter 1: A Quiet Morning', summary: 's1', preview: 'p1' }, { title: 'Why Kites', summary: 's2', preview: 'p2' }, { title: 'The Rope', summary: 's3', preview: 'p3' }, { title: 'Good Morning', summary: 's4', preview: 'p4' }, { title: 'Extra', summary: 'x', preview: 'x' }] };
  const { script: next, ignored } = mergeAiPlan(script, answer);
  assert.equal(next.chapters.length, 4);
  assert.deepEqual(next.chapters.map((c) => c.title), ['A Quiet Morning', 'Why Kites', 'The Rope', 'Good Morning']);
  assert.deepEqual(next.chapters.map((c) => c.beat), ['Hook', 'Promise', 'Rising story', 'Close']);
  assert.equal(next.titlePreview, 'A child asks why.');
  assert.ok(ignored.some((l) => /has 4 chapters but the answer had 5/.test(l)));
  const short = mergeAiPlan(script, { chapters: [{ title: 'Only one', summary: 's', preview: 'p' }] });
  assert.equal(short.script.chapters[0].title, 'Only one');
  assert.equal(short.script.chapters[1].title, '');
});

test('a speaker written as the character code is turned into the character name', () => {
  const run = readyRun('120');
  const base: Script = { ...startScript(run), scenes: [scene(0, 'EXT. ROOFTOP - DAWN')] };
  const { script } = mergeAiChapter(run, base, 0, { scenes: [{ slugline: 'EXT. ROOFTOP - DAY', action: 'x', environment: 'ENV-ROOFTOP', shots: 1, lines: [{ speaker: 'CH-MEERA', text: 'Hello' }, { speaker: 'ch-meera', text: 'Again' }] }] });
  assert.deepEqual(script.scenes.flatMap((s) => s.lines.map((l) => l.speaker)), ['MEERA', 'MEERA']);
});

test('a chapter answer is read strictly and replaces only that chapter\'s scenes', () => {
  const run = readyRun('120');
  const base: Script = { ...startScript(run), scenes: [scene(0, 'EXT. ROOFTOP - DAWN'), scene(1, 'EXT. ROOFTOP - DAY'), scene(1, 'EXT. GHAT - DAY'), scene(2, 'EXT. GHAT - SUNSET')] };
  const answer = { scenes: [
    { slugline: 'ext. ghat – dawn', action: 'Meera\nwalks.', environment: 'env-ghat', characters: ['ch-meera', 'CH-GHOST', 'ch-meera'], facts: ['f1', 'F9'], shots: 7, lines: [{ speaker: 'narrator', text: ' The river wakes. ' }, { speaker: 'meera', text: 'Hello' }, { speaker: '', text: 'x' }] },
    { slugline: 'no slugline', action: 'x', environment: 'ENV-GHAT', shots: 1, lines: [] },
    { slugline: 'INT. HOUSE - NIGHT', action: 'x', environment: 'ENV-NOWHERE', shots: 0, lines: [{ speaker: 'Stranger', text: 'Hi' }] }] };
  const { script, ignored } = mergeAiChapter(run, base, 1, answer);
  assert.deepEqual(script.scenes.map((s) => [s.chapter, s.slugline]), [[0, 'EXT. ROOFTOP - DAWN'], [1, 'EXT. GHAT - DAWN'], [1, 'INT. HOUSE - NIGHT'], [2, 'EXT. GHAT - SUNSET']]);
  const first = script.scenes[1];
  assert.equal(first.environment, 'ENV-GHAT');
  assert.deepEqual(first.characters, ['CH-MEERA']);
  assert.deepEqual(first.facts, ['F1']);
  assert.equal(first.shots, 3, 'shots are held to 1 to 3');
  assert.equal(first.action, 'Meera walks.');
  assert.deepEqual(first.lines, [{ speaker: 'NARRATOR (V.O.)', text: 'The river wakes.' }, { speaker: 'MEERA', text: 'Hello' }]);
  assert.equal(script.scenes[2].environment, '');
  assert.equal(script.scenes[2].shots, 1);
  assert.ok(ignored.some((l) => /"no slugline" is not a slugline/.test(l)));
  assert.ok(ignored.some((l) => /CH-GHOST not in the bible/.test(l)));
  assert.ok(ignored.some((l) => /ENV-NOWHERE is not in the bible/.test(l)));
});

test('one round trip drafts a plan or a chapter; an answer with nothing usable never wipes what is there', async () => {
  let run = readyRun('120');
  run = withScript(run, startScript(run));
  const plan = await draftPlanWithAi(async () => JSON.stringify({ titlePreview: 'x', chapters: [{ title: 'A', summary: 's', preview: 'p' }] }), run, { niche });
  assert.equal(plan.script.chapters[0].title, 'A');
  await assert.rejects(() => draftPlanWithAi(async () => 'nope', run, { niche }), /did not return JSON/);
  await assert.rejects(() => draftPlanWithAi(async () => '{}', run, { niche }), /changed nothing/);
  const ok = await draftChapterWithAi(async () => JSON.stringify({ scenes: [{ slugline: 'EXT. ROOFTOP - DAWN', action: 'a', environment: 'ENV-ROOFTOP', shots: 1, lines: [{ speaker: 'NARRATOR (V.O.)', text: 'hi' }] }] }), run, 0, { niche });
  assert.ok(ok.script.scenes.length >= 1);
  const withScenes = withScript(run, ok.script);
  await assert.rejects(() => draftChapterWithAi(async () => JSON.stringify({ scenes: [{ slugline: 'bad', action: 'a' }] }), withScenes, 0, { niche }), /no usable scene/);
  await assert.rejects(() => draftChapterWithAi(async () => '{}', withScenes, 9, { niche }), /no such chapter/);
  assert.equal(scriptOf(withScenes).scenes.length, ok.script.scenes.length, 'the run is untouched');
});

test('a chapter that comes back short is asked for the missing shots, and the app no longer cuts a long answer at 40 scenes', async () => {
  let run = readyRun('600');
  run = withScript(run, startScript(run));
  const planned = budgetFor(run, scriptOf(run)).perChapter[0];
  assert.ok(planned >= 4, `planned ${planned}`);
  const sceneJson = (n: number) => ({ slugline: `EXT. ROOFTOP - DAY ${n}`.replace(/ \d+$/, ''), action: `a${n}`, environment: 'ENV-ROOFTOP', shots: 1, lines: [{ speaker: 'NARRATOR (V.O.)', text: `line ${n}` }] });
  const prompts: string[] = [];
  const ask = async (prompt: string) => {
    prompts.push(prompt);
    const have = prompts.length === 1 ? 0 : Math.floor(planned / 2);
    const give = prompts.length === 1 ? Math.floor(planned / 2) : planned - have;
    return JSON.stringify({ scenes: Array.from({ length: give }, (_, i) => sceneJson(have + i + 1)) });
  };
  const done = await draftChapterWithAi(ask, run, 0, { niche });
  assert.equal(prompts.length, 2, 'one first request and one for the missing shots');
  assert.match(prompts[1], new RegExp(`${Math.floor(planned / 2)} of the chapter's ${planned} narrated shots are already written`));
  assert.equal(chapterShotTotal(done.script, 0), planned);
  assert.equal(done.script.scenes.filter((scene) => scene.chapter === 0)[0].action, 'a1', 'the first scenes stay first');
  const long = await draftChapterWithAi(async () => JSON.stringify({ scenes: Array.from({ length: 75 }, (_, i) => sceneJson(i + 1)) }), run, 0, { niche });
  assert.equal(long.script.scenes.filter((scene) => scene.chapter === 0).length, 75, 'no cut at 40 scenes');
  let calls = 0;
  const stuck = await draftChapterWithAi(async () => { calls += 1; if (calls > 1) throw new Error('down'); return JSON.stringify({ scenes: [sceneJson(1)] }); }, run, 0, { niche });
  assert.equal(stuck.script.scenes.filter((scene) => scene.chapter === 0).length, 1, 'a failed extra request keeps what was written');
});

test('the script is approved only after the brief, the research and the bible, and reopening any of them reopens the script', () => {
  const fresh = createRun('x', 'Sanatan', 'step-by-step', lib);
  assert.throws(() => approveScript(fresh), /Approve the brief, the research and the bible first/);
  const run = readyRun('120');
  const approved = approveScript(withScript(run, { ...startScript(run), scenes: [scene(0, 'EXT. A - DAY')] }));
  assert.equal(scriptOf(approved).approved, true);
  assert.equal(approved.step, 4);
  assert.equal(scriptOf(reopenScript(approved)).approved, false);
  assert.equal(scriptOf(reopenBible(approved)).approved, false);
  assert.equal(scriptOf(reopenResearch(approved)).approved, false);
  assert.equal(scriptOf(reopenBrief(approved, lib)).approved, false);
  assert.equal(scriptOf(reopenBible(approved)).scenes.length, 1, 'the scenes are kept');
});

test('wordsPerSecond: English and Hindi keep their old values, other languages get their own pace (audit C-008)', async () => {
  const { wordsPerSecond } = await import('./script.ts');
  const rate = (narrationLanguage?: string) => wordsPerSecond({ narrationLanguage } as never);
  assert.equal(rate('English'), 2.5);
  assert.equal(rate(undefined), 2.5);
  assert.equal(rate('Hindi'), 2);
  assert.equal(rate('Hinglish / Hindi'), 2);
  assert.equal(rate('Spanish'), 2.9);
  assert.equal(rate('German'), 2.2);
  assert.equal(rate('Some made-up language'), 2.5);
});
