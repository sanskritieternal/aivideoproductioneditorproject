// Plan 48, slices 0 and 1 (APP-267, APP-268): the field guide, and the per-shot choices (camera feel, second movement, continuity, persona,
// Creative DNA, visual triggers, voice source, transition length) from the draft to 5_Shots.md, the checker, the importer and the model's answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyProjectPackage, parseProjectPackage } from '../services/projectPackage.ts';
import { bibleOf, defaultBible, withBible } from './bible.ts';
import { checkProject } from './checker/index.ts';
import { FIELD_GUIDES, SHOT_GUIDE, plannedFields } from './fieldGuide.ts';
import { DIRECTOR_PERSONA_IDS } from './shotIds.ts';
import { readContinuity, readDna, readFeelId, readPersona, readTransitionSeconds, readVideoResolution, readVoiceSource } from './shotFields.ts';
import { buildShotsPrompt, chapterShots, emptyDraft, mergeAiShots, packageOf, shotPlan, shotsOf, shotsToText, withShots } from './shots.ts';
import { ctx, scriptedRun } from './testRun.ts';
import type { Run, ShotDraft } from './types.ts';

const fill = (run: Run, extra: Partial<ShotDraft> = {}): Run => {
  const shots = shotsOf(run);
  const drafts = { ...shots.drafts };
  for (const s of shotPlan(run).filter((x) => x.kind === 'narrated')) {
    drafts[s.key] = { ...emptyDraft(), action: `Action of ${s.label}.`, prompt: 'wide shot, Meera in a red scarf with braided hair on a rooftop, soft light', keyMessage: 'Key', cameraAngle: 'wide, eye level',
      shotType: 'medium', lighting: 'golden_hour', camera: 'arri-alexa35', lens: '35mm', movement: 'dolly-in', motionPrompt: 'Slow push in.', sfx: 'Wind.', music: s.key.endsWith('.1') ? 'Soft strings' : '', transition: 'CROSS_FADE', ...extra };
  }
  return withShots(run, { ...shots, drafts });
};

const ALL: Partial<ShotDraft> = {
  movement2: 'tilt-down', focus: 'shallow', stability: 'gimbal', pace: 'slow', continuity: 'on', persona: 'warm-adventure', dna: 'pacingMode: urgent, cameraBehavior: handheld',
  triggers: 'red scarf, kite string', voiceSource: 'model', transitionSeconds: '2.5',
  composition: 'rule_of_thirds', weather: 'fog', eyeline: 'direct', screenSide: 'left', focalLength: '35', aperture: '2.8', focusDistance: '2', audioPolicy: 'no-music', videoResolution: '1080p', clipSeconds: '6',
};

test('a shot that leaves the new choices out is written exactly as before: no new lines', () => {
  const text = shotsToText(fill(scriptedRun()));
  for (const key of ['cameraMovementPreset2', 'focusStyle', 'cameraStability', 'cameraPace', 'Continuity context', 'voiceSource', 'leaveOut', 'compositionPresetId', 'weatherPresetId', 'eyelinePresetId', 'screenSideId', 'focalLengthMm', 'apertureStop', 'focusDistanceM', 'audioPolicy']) assert.ok(!text.includes(`${key}:`), `${key} must not be written when empty`);
  assert.match(text, /transitionOut\.duration: 1\n/);
});

test('the new choices go into 5_Shots.md and the importer reads each one back', () => {
  const run = fill(scriptedRun(), ALL);
  const text = shotsToText(run);
  const parsed = parseProjectPackage([{ name: '5_Shots.md', text }]);
  const shot = parsed.shots.find((s) => s.shot === 1) as Record<string, unknown>;
  assert.equal(shot.cameraMovementPreset2, 'tilt-down');
  assert.equal(shot.focusStyle, 'shallow');
  assert.equal(shot.cameraStability, 'gimbal');
  assert.equal(shot.cameraPace, 'slow');
  assert.equal(shot.usePreviousShotContext, true);
  assert.equal(shot.directorPersonaOverride, 'warm-adventure');
  assert.deepEqual(shot.creativeDNAOverride, { pacingMode: 'urgent', cameraBehavior: 'handheld' });
  assert.deepEqual(shot.visualTriggers, ['red scarf', 'kite string']);
  assert.equal(shot.voiceSource, 'model');
  assert.equal(shot.plannedTransition, 'cross fade, 2.5 s');
  assert.deepEqual([shot.compositionPresetId, shot.weatherPresetId, shot.eyelinePresetId, shot.screenSideId, shot.focalLengthMm, shot.apertureStop, shot.focusDistanceM, shot.audioPolicy], ['rule_of_thirds', 'fog', 'direct', 'left', 35, 2.8, 2, 'no-music']);
  assert.deepEqual(parsed.warnings.filter((w) => /Continuity|voiceSource/.test(w)), []);
});

test('Force Off is read as false, Auto as nothing, a word that is none of them is said', () => {
  const read = (value: string) => parseProjectPackage([{ name: '5_Shots.md', text: `# Shots\n\n\`\`\`\n### Shot S001-01 — Scene 1\n\nshot: 1\nprompt: a lamp\nContinuity context: ${value}\n\`\`\`\n` }]);
  assert.equal((read('Force Off').shots[0] as Record<string, unknown>).usePreviousShotContext, false);
  assert.equal((read('Auto').shots[0] as Record<string, unknown>).usePreviousShotContext, undefined);
  assert.equal(read('Sometimes').warnings.filter((w) => /Continuity context/.test(w)).length, 1);
});

test('the checker knows the new fields and accepts their ids; a wrong id is an error that names it', () => {
  const good = packageOf(fill(scriptedRun(), ALL));
  const result = checkProject(good, ctx);
  assert.deepEqual(result.warnings.filter((w) => /unknown field/.test(w)), []);
  assert.deepEqual(result.errors.filter((e) => /focusStyle|cameraStability|cameraPace|cameraMovementPreset2|Continuity|voiceSource|transitionOut\.duration/.test(e)), []);
  const bad = checkProject(packageOf(fill(scriptedRun(), { ...ALL, focus: 'dreamy', movement2: 'warp', pace: 'ludicrous' })), ctx);
  assert.ok(bad.errors.some((e) => /focusStyle 'dreamy'/.test(e)));
  assert.ok(bad.errors.some((e) => /cameraPace 'ludicrous'/.test(e)));
  assert.ok(bad.errors.some((e) => /cameraMovementPreset2 'warp'/.test(e)));
});

test('the checker accepts the frame, weather, eyeline, screen side, lens numbers and audio policy, and names a wrong one (APP-322)', () => {
  const good = checkProject(packageOf(fill(scriptedRun(), ALL)), ctx);
  assert.deepEqual(good.errors.filter((e) => /compositionPresetId|weatherPresetId|eyelinePresetId|screenSideId|focalLengthMm|apertureStop|focusDistanceM|audioPolicy/.test(e)), []);
  assert.deepEqual(good.warnings.filter((w) => /unknown field/.test(w)), []);
  const bad = checkProject(packageOf(fill(scriptedRun(), { ...ALL, composition: 'wobbly', screenSide: 'up', focalLength: '5000', aperture: 'wide', focusDistance: '0', audioPolicy: 'loud' })), ctx);
  for (const word of ["compositionPresetId 'wobbly'", "screenSideId 'up'", "focalLengthMm '5000'", "apertureStop 'wide'", "focusDistanceM '0'", "audioPolicy 'loud'"]) assert.ok(bad.errors.some((e) => e.includes(word)), word);
});

test('reading the model\'s answer for the frame and sound fields: ids and words are kept, anything else is left out and said (APP-322)', () => {
  const run = scriptedRun();
  const key = chapterShots(run, 0)[0].key;
  const good = mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', composition: 'Rule of Thirds', weather: 'drizzle', eyeline: 'looking away', screenSide: 'screen right', focalLength: '35 mm', aperture: 'f/2.8', focusDistance: '1,5', audioPolicy: 'Narration Only' }] });
  const d = good.shots.drafts[key];
  assert.deepEqual([d.composition, d.weather, d.eyeline, d.screenSide, d.focalLength, d.aperture, d.focusDistance, d.audioPolicy], ['rule_of_thirds', 'light_rain', 'away', 'right', '35', '2.8', '1.5', 'narration-only']);
  const bad = mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', composition: 'zigzag', weather: 'raining cats', eyeline: 'sideways glance', screenSide: 'top', focalLength: '1', aperture: '99', focusDistance: 'far', audioPolicy: 'loud' }] });
  const e = bad.shots.drafts[key];
  assert.deepEqual([e.composition, e.weather, e.eyeline, e.screenSide, e.focalLength, e.aperture, e.focusDistance, e.audioPolicy], ['', '', '', '', '', '', '', '']);
  for (const word of ['composition', 'weather', 'eyeline', 'screen side', 'focal length', 'aperture', 'focus distance', 'audio policy']) assert.ok(bad.ignored.some((line) => line.includes(word)), `${word} should be said`);
});

test('a second movement needs a first one', () => {
  const files = packageOf(fill(scriptedRun(), ALL));
  const result = checkProject({ ...files, shots: files.shots.replace(/cameraMovementPreset: dolly-in/g, 'cameraMovementPreset: none') }, ctx);
  assert.ok(result.errors.some((e) => /cameraMovementPreset2 is set but cameraMovementPreset is empty or none/.test(e)));
});

test('reading the model\'s answer: ids are kept, anything else is left out and said', () => {
  const run = scriptedRun();
  const key = chapterShots(run, 0)[0].key;
  const good = mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', focus: 'Rack Subject', stability: 'subtle handheld', pace: 'brisk', movement: 'dolly-in', movement2: 'tilt-down', continuity: 'Force Off', persona: 'lucas', dna: 'pacingMode: urgent; notes: keep it plain', triggers: 'a, b', transitionSeconds: '9', transition: 'CROSS_FADE' }] });
  const d = good.shots.drafts[key];
  assert.deepEqual([d.focus, d.stability, d.pace, d.movement2, d.continuity, d.persona, d.dna, d.triggers, d.transitionSeconds], ['rack-subject', 'subtle-handheld', 'brisk', 'tilt-down', 'off', 'lucas', 'pacingMode: urgent, notes: keep it plain', 'a, b', '5']);
  const bad = mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', focus: 'blurry', pace: 'warp', movement: 'dolly-in', movement2: 'nonsense', continuity: 'maybe', persona: 'nobody', dna: 'pacingMode: sleepy, mood: x', transitionSeconds: 'long', transition: 'CROSS_FADE' }] });
  const e = bad.shots.drafts[key];
  assert.deepEqual([e.focus, e.pace, e.movement2, e.continuity, e.persona, e.dna, e.transitionSeconds], ['', '', '', '', '', '', '']);
  for (const word of ['focus', 'pace', 'second movement', 'continuity', 'director persona', 'Creative DNA', 'transition length']) assert.ok(bad.ignored.some((line) => line.includes(word)), `${word} should be said`);
  const none = mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', movement: 'none', movement2: 'tilt-down' }] });
  assert.equal(none.shots.drafts[key].movement2, '');
  assert.ok(none.ignored.some((line) => /second movement needs a first one/.test(line)));
});

test('the readers: Auto and empty are empty, case and spaces are forgiven', () => {
  assert.equal(readFeelId(['shallow'], 'None'), '');
  assert.equal(readFeelId(['rack-subject'], 'Rack_Subject'), 'rack-subject');
  assert.equal(readFeelId(['shallow'], 'x'), undefined);
  assert.equal(readContinuity('FORCE ON'), 'on');
  assert.equal(readContinuity('auto'), '');
  assert.equal(readPersona('None'), '');
  assert.equal(readPersona('Warm Adventure'), 'warm-adventure');
  assert.equal(readVoiceSource('Provider'), 'provider');
  assert.equal(readVoiceSource('radio'), undefined);
  assert.equal(readTransitionSeconds('1,5'), '1.5');
  assert.equal(readTransitionSeconds('0.01'), '0.2');
  assert.deepEqual(readDna('pacingMode: urgent, foo: bar'), { text: 'pacingMode: urgent', dropped: ['foo: bar'] });
});

test('the director persona ids are the ones the editor ships', () => {
  const source = fs.readFileSync('src/workspaces/project-hub/directorPersonas.ts', 'utf8');
  const block = source.slice(source.indexOf('const BASE_DIRECTOR_PERSONAS'));
  const ids = [...block.slice(0, block.indexOf('];')).matchAll(/\bid:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(DIRECTOR_PERSONA_IDS, ids);
});

test('the field guide: every field marked written is read back from a package, and every planned one has a tracker row', () => {
  const base = scriptedRun();
  const bible = bibleOf(base);
  bible.characters.find((c) => c.id === 'CH-MEERA')!.fields.outfits = 'Festival wrap = saffron wrap';
  const run = fill(withBible(base, bible), { ...ALL, outfits: 'Meera = Festival wrap', filmLookOverride: 'off | flashback', leaveOut: 'text, a logo' });
  const files = packageOf(run);
  const parsed = parseProjectPackage([
    { name: '1_Brief.md', text: files.brief }, { name: '2_Research.md', text: files.research }, { name: '3_Production_Bible.md', text: files.bible },
    { name: '4_Script.txt', text: files.script }, { name: '5_Shots.md', text: files.shots },
  ]);
  const seen = new Set<string>(parsed.shots.flatMap((s) => Object.keys(s)));
  const unread = Object.entries(SHOT_GUIDE).filter(([, e]) => e.how === 'written').map(([key, e]) => (e.how === 'written' && e.as) || key).filter((key) => !seen.has(key));
  assert.deepEqual(unread, []);
  const tracker = fs.readFileSync('tracker/APP.md', 'utf8');
  for (const { item, table, field } of plannedFields()) assert.ok(tracker.includes(`| ${item} |`), `${table}.${field} is planned for ${item}, which has no tracker row`);
  assert.ok(Object.keys(FIELD_GUIDES).length >= 12);
});

test('a shot size goes into 5_Shots.md, is read back, and a bad one is an error that names it (plan 54)', () => {
  const run = fill(scriptedRun(), { videoResolution: '2160p' });
  const text = shotsToText(run);
  assert.match(text, /videoResolution: 2160p/);
  const parsed = parseProjectPackage([{ name: '5_Shots.md', text }]);
  assert.equal((parsed.shots.find((shot) => shot.shot === 1) as Record<string, unknown>).videoResolution, '2160p');
  assert.equal(checkProject(packageOf(run), ctx).errors.some((e) => /videoResolution/.test(e)), false);
  assert.ok(checkProject(packageOf(fill(scriptedRun(), { videoResolution: '8K' })), ctx).errors.some((e) => e.includes("videoResolution '8K'")));
  assert.equal(/videoResolution/.test(shotsToText(fill(scriptedRun())).replace(/^.*optional.*$/gm, '')), false, 'a shot with no size writes no line');
});

test('reading the model\'s answer for a shot size: a size is kept, a wish for "default" is empty, anything else is left out and said', () => {
  assert.equal(readVideoResolution('1080p'), '1080p');
  assert.equal(readVideoResolution(' 1080P '), '1080p');
  assert.equal(readVideoResolution(''), '');
  assert.equal(readVideoResolution('auto'), '');
  assert.equal(readVideoResolution('8k'), undefined);
  const run = scriptedRun();
  const key = chapterShots(run, 0)[0].key;
  assert.equal(mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', videoResolution: '720p' }] }).shots.drafts[key].videoResolution, '720p');
  const bad = mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', videoResolution: 'huge' }] });
  assert.equal(bad.shots.drafts[key].videoResolution, '');
  assert.ok(bad.ignored.some((line) => line.includes('video resolution')));
});

test('the project size is written in the bible, read back, and a bad one is said (plan 54)', () => {
  const base = scriptedRun();
  const bible = bibleOf(base);
  bible.basics.videoResolution = '1440p';
  const files = packageOf(withBible(base, bible));
  const parsed = parseProjectPackage([{ name: '3_Production_Bible.md', text: files.bible }]);
  assert.equal(parsed.story.videoResolution, '1440p');
  bible.basics.videoResolution = '8k';
  const bad = parseProjectPackage([{ name: '3_Production_Bible.md', text: packageOf(withBible(base, bible)).bible }]);
  assert.equal(bad.story.videoResolution, undefined);
  assert.ok(bad.warnings.some((w) => /videoResolution "8k"/.test(w)));
});

test('applying a package puts the project size on the story and each shot size on its shot (plan 54)', () => {
  const base = scriptedRun();
  const bible = bibleOf(base);
  bible.basics.videoResolution = '1080p';
  const run = fill(withBible(base, bible), { videoResolution: '720p' });
  const files = packageOf(run);
  const parsed = parseProjectPackage([
    { name: '1_Brief.md', text: files.brief }, { name: '2_Research.md', text: files.research }, { name: '3_Production_Bible.md', text: files.bible },
    { name: '4_Script.txt', text: files.script }, { name: '5_Shots.md', text: files.shots },
  ]);
  const result = applyProjectPackage({ storyBible: { title: '', logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as never, references: [], shotPrompts: [], sceneWall: null } as never, parsed, { now: () => 1, fromRun: 'test' });
  const state = result.state as unknown as { storyBible: { videoResolution?: string }; shotPrompts: Array<{ shot: number; videoResolution?: string }> };
  assert.equal(state.storyBible.videoResolution, '1080p', 'the project size reaches the story');
  assert.equal(state.shotPrompts.find((shot) => shot.shot === 1)?.videoResolution, '720p', 'a shot size reaches its shot');
});

test('a shot length goes into 5_Shots.md, is read back as a number, and a bad one is an error that names it (APP-933, GEN-050)', () => {
  const run = fill(scriptedRun(), { clipSeconds: '6' });
  const text = shotsToText(run);
  assert.match(text, /clipSeconds: 6\n/);
  const parsed = parseProjectPackage([{ name: '5_Shots.md', text }]);
  assert.equal((parsed.shots.find((shot) => shot.shot === 1) as Record<string, unknown>).clipSeconds, 6);
  assert.equal(checkProject(packageOf(run), ctx).errors.some((e) => /clipSeconds/.test(e)), false);
  assert.ok(checkProject(packageOf(fill(scriptedRun(), { clipSeconds: '99' })), ctx).errors.some((e) => e.includes("clipSeconds '99'")));
  assert.ok(checkProject(packageOf(fill(scriptedRun(), { clipSeconds: 'long' })), ctx).errors.some((e) => e.includes("clipSeconds 'long'")));
  const plain = shotsToText(fill(scriptedRun()));
  assert.equal((plain.match(/^clipSeconds:/gm) || []).length, (plain.match(/^ *CARD:/gm) || []).length, 'a narrated shot with no length writes no line; a card writes its planned seconds');
});

test("the model's answer for a shot length: a number from 1 to 60 is kept, anything else is left out and said", () => {
  const run = scriptedRun();
  const key = chapterShots(run, 0)[0].key;
  assert.equal(mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', clipSeconds: 8 }] }).shots.drafts[key].clipSeconds, '8');
  assert.equal(mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', clipSeconds: '' }] }).shots.drafts[key].clipSeconds, '');
  const bad = mergeAiShots(run, 0, { shots: [{ key, prompt: 'p', clipSeconds: 200 }] });
  assert.equal(bad.shots.drafts[key].clipSeconds, '');
  assert.ok(bad.ignored.some((line) => line.includes('clip length')));
});

test('an imported shot length reaches the saved shot as clipSeconds (APP-933, GEN-050)', () => {
  const files = packageOf(fill(scriptedRun(), { clipSeconds: '8' }));
  const parsed = parseProjectPackage([
    { name: '1_Brief.md', text: files.brief }, { name: '2_Research.md', text: files.research }, { name: '3_Production_Bible.md', text: files.bible },
    { name: '4_Script.txt', text: files.script }, { name: '5_Shots.md', text: files.shots },
  ]);
  const result = applyProjectPackage({ storyBible: { title: '', logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as never, references: [], shotPrompts: [], sceneWall: null } as never, parsed, { now: () => 1, fromRun: 'test' });
  const state = result.state as unknown as { shotPrompts: Array<{ shot: number; clipSeconds?: number }> };
  assert.equal(state.shotPrompts.find((shot) => shot.shot === 1)?.clipSeconds, 8);
});

test('a shot whose spoken line does not fit its planned seconds says so in the prompt; an ordinary shot does not (GEN-051)', () => {
  const base = scriptedRun();
  const LONG = 'Kites climb, one after another, over the roofs and the dust and the drying cloth, and the children on every rooftop go quiet and tip their heads back and watch the strings pull, and for a long slow moment the whole town seems to hold its breath together.';
  const run = JSON.parse(JSON.stringify(base).split('Kites climb.').join(LONG).split('The Sun turns north. The wind rises.').join('Look.')) as Run;
  const chapter = [0, 1, 2, 3, 4, 5].find((c) => chapterShots(run, c).length >= 2) as number;
  const prompt = buildShotsPrompt(run, chapter, { music: undefined } as never);
  const line = prompt.split(String.fromCharCode(10)).find((l) => /^- key 1\.1 /.test(l.trim())) || '';
  assert.match(line, /its spoken line needs about \d+(\.5)? s\)/);
  const ordinary = buildShotsPrompt(base, chapter, { music: undefined } as never).split(String.fromCharCode(10)).filter((l) => /^- key /.test(l.trim()));
  assert.ok(ordinary.length >= 2);
  for (const l of ordinary) assert.equal(/spoken line needs/.test(l), false, 'a line that fits adds nothing');
  assert.match(prompt, /Set it when a shot line above says its spoken line needs more seconds than planned/);
});

test('the project language starts from the brief, is written in the bible, read back onto the project, and a bad one is said (plan 100 follow-up)', () => {
  const base = scriptedRun();
  const hindi = { ...base, brief: { ...base.brief, narrationLanguage: 'Hindi in Devanagari' } };
  assert.equal(defaultBible(hindi).basics.projectLanguage, 'hi');
  assert.equal(defaultBible({ ...base, brief: { ...base.brief, narrationLanguage: 'English' } }).basics.projectLanguage, 'en');
  assert.equal(defaultBible({ ...base, brief: { ...base.brief, narrationLanguage: 'Klingon' } }).basics.projectLanguage, '', 'a language the app does not know leaves it empty');
  const files = packageOf(withBible(hindi, defaultBible(hindi)));
  assert.match(files.bible, /projectLanguage: hi/);
  const parsed = parseProjectPackage([{ name: '3_Production_Bible.md', text: files.bible }]);
  assert.equal(parsed.story.projectLanguage, 'hi');
  const result = applyProjectPackage({ storyBible: { title: '', logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as never, references: [], shotPrompts: [], sceneWall: null } as never, parsed, { now: () => 1 });
  assert.equal((result.state as unknown as { storyBible: { projectLanguage?: string } }).storyBible.projectLanguage, 'hi', 'the language reaches the story');
  const bible = bibleOf(base);
  bible.basics.projectLanguage = 'xx';
  const bad = parseProjectPackage([{ name: '3_Production_Bible.md', text: packageOf(withBible(base, bible)).bible }]);
  assert.equal(bad.story.projectLanguage, undefined);
  assert.ok(bad.warnings.some((w) => /projectLanguage "xx"/.test(w)));
});

test('applying a package keeps the sound policy of each shot, and a wrong one is said (APP-964)', () => {
  const run = fill(scriptedRun(), { audioPolicy: 'dialogue-only' });
  const files = packageOf(run);
  const parsed = parseProjectPackage([
    { name: '1_Brief.md', text: files.brief }, { name: '2_Research.md', text: files.research }, { name: '3_Production_Bible.md', text: files.bible },
    { name: '4_Script.txt', text: files.script }, { name: '5_Shots.md', text: files.shots },
  ]);
  const blank = { storyBible: { title: '', logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as never, references: [], shotPrompts: [], sceneWall: null } as never;
  const state = applyProjectPackage(blank, parsed, { now: () => 1 }).state as unknown as { shotPrompts: Array<{ shot: number; audioPolicy?: string }> };
  assert.equal(state.shotPrompts.find((shot) => shot.shot === 1)?.audioPolicy, 'dialogue-only', 'the sound policy reaches the shot');
  const wrong = JSON.parse(JSON.stringify(parsed)) as typeof parsed;
  (wrong.shots[0] as Record<string, unknown>).audioPolicy = 'loud';
  const said = applyProjectPackage(blank, wrong, { now: () => 1 });
  assert.equal((said.state as unknown as { shotPrompts: Array<{ shot: number; audioPolicy?: string }> }).shotPrompts.find((shot) => shot.shot === 1)?.audioPolicy, undefined);
});
