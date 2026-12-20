// The Setup lines of 1_Brief.md (step 0 of the generator, GEN-062): written, read back, checked, and used to fill Project Setup in the editor (APP-965).
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyProjectPackage, parseProjectPackage } from '../services/projectPackage.ts';
import { extractSetupFromPackage } from '../services/projectSetup.ts';
import { briefIssues, briefToText, defaultBrief, parseBriefText, SETUP_BRIEF_KEYS } from './brief.ts';
import { cartoonRun } from './cartoonFixture.ts';
import { packageOf } from './shots.ts';
import { lib } from './testRun.ts';

const parse = (files: ReturnType<typeof packageOf>) => parseProjectPackage([
  { name: '1_Brief.md', text: files.brief }, { name: '2_Research.md', text: files.research }, { name: '3_Production_Bible.md', text: files.bible },
  { name: '4_Script.txt', text: files.script }, { name: '5_Shots.md', text: files.shots },
]);
const blank = { storyBible: { title: '', logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' } as never, references: [], shotPrompts: [], sceneWall: null } as never;

test('a new brief has every Setup line, empty where it follows the editor, and 1_Brief.md writes and reads them back', () => {
  const { brief } = defaultBrief('A topic', null);
  for (const key of SETUP_BRIEF_KEYS) assert.ok(key in brief, key);
  assert.equal(brief.secondsPerShot, '8');
  assert.equal(brief.musicVolume, '');
  const run = cartoonRun();
  const back = parseBriefText(briefToText(run.brief)).brief;
  for (const key of SETUP_BRIEF_KEYS) assert.equal(back[key], run.brief[key], key);
  assert.equal(back.chainLongShots, 'yes');
});

test('a wrong Setup value is an error on the brief, and an empty one is not', () => {
  const brief = { ...cartoonRun().brief, videoResolution: '9000p', imageSize: '3K', chainLongShots: 'maybe', musicVolume: '150', musicFadeIn: '40' };
  const fields = briefIssues(brief, { niches: lib.niches, structures: lib.structures, frameRules: lib.frameRules }).filter((issue) => issue.level === 'error').map((issue) => issue.field);
  for (const key of ['videoResolution', 'imageSize', 'chainLongShots', 'musicVolume', 'musicFadeIn']) assert.ok(fields.includes(key), key);
  const empty = { ...cartoonRun().brief, videoResolution: '', imageSize: '', chainLongShots: '', musicVolume: '', musicDuck: '', musicFadeIn: '', musicFadeOut: '' };
  assert.equal(briefIssues(empty, { niches: lib.niches, structures: lib.structures, frameRules: lib.frameRules }).some((issue) => issue.level === 'error' && SETUP_BRIEF_KEYS.includes(issue.field ?? '')), false);
});

test('importing the package puts chaining and the music mix on the project, and a wrong line is said and left out', () => {
  const files = packageOf(cartoonRun());
  const parsed = parse(files);
  assert.deepEqual(parsed.warnings, []);
  assert.equal(parsed.story.chainLongShots, true);
  assert.deepEqual(parsed.story.musicMix, { volume: 0.6, duck: true, fadeInSeconds: 2, fadeOutSeconds: 3 });
  const story = (applyProjectPackage(blank, parsed, { now: () => 1 }).state as unknown as { storyBible: { chainLongShots?: boolean; musicMix?: Record<string, unknown>; videoResolution?: string } }).storyBible;
  assert.equal(story.chainLongShots, true);
  assert.deepEqual(story.musicMix, { volume: 0.6, duck: true, fadeInSeconds: 2, fadeOutSeconds: 3 });
  assert.equal(story.videoResolution, '1080p');
  const bad = parse({ ...files, brief: files.brief.replace('chainLongShots: yes', 'chainLongShots: maybe').replace('musicVolume: 60', 'musicVolume: 400') });
  assert.equal(bad.story.chainLongShots, undefined);
  assert.equal((bad.story.musicMix as Record<string, unknown>).volume, undefined);
  assert.ok(bad.warnings.some((w) => /chainLongShots "maybe"/.test(w)) && bad.warnings.some((w) => /musicVolume "400"/.test(w)));
});

test('the Setup upload of the editor reads seconds per shot, sizes and the aspect ratio from the brief', () => {
  const setup = extractSetupFromPackage(parse(packageOf(cartoonRun())));
  assert.equal(setup.videoSeconds, 8, 'seconds per clip from secondsPerShot (APP-965)');
  assert.equal(setup.imageSize, '2K');
  assert.equal(setup.videoResolution, '1080p');
  assert.equal(setup.aspectRatio, '16:9');
});

test('the title card, the chapter banner and the end card carry their own length, so they film at the planned seconds too', () => {
  const parsed = parse(packageOf(cartoonRun()));
  const seconds = parsed.shots.map((shot) => (shot as unknown as { clipSeconds?: number }).clipSeconds);
  assert.equal(seconds.length, 15);
  assert.ok(seconds.every((value) => value === 8), `every shot of the cartoon has clipSeconds 8, got ${seconds.join(', ')}`);
});
