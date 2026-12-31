import test from 'node:test';
import assert from 'node:assert/strict';
import { cartoonRun } from './cartoonFixture.ts';
import { applyImport, previewImport } from './importStep.ts';
import { remapForRemove, remapSceneDrafts, shotsOf } from './shots.ts';
import { scriptOf } from './script.ts';
import { baselineForSavedPaths, isRecordingOld, mediaKeyOf, reconcileShotTracking, spokenLineHash } from '../services/shotIdentity.ts';
import { shotsToRecord } from '../services/narratorVoice.ts';
import { applyProjectPackage, parseProjectPackage, type ProjectPackageState } from '../services/projectPackage.ts';
import type { Run } from './types.ts';
import type { ShotPrompt, StoryBible } from '../types';

// Audit F-0098: importing a revised film must not put old pictures, clips and recordings on other shots.

const empty = (): ProjectPackageState => ({ storyBible: { title: '' } as StoryBible, references: [], shotPrompts: [], sceneWall: null });
const approved = (run: Run): Run => ({ ...run, approved: [1, 2, 3, 4, 5] });

/** Every shot gets its own picture, clip and recording, named after the line or prompt it was made for. */
const withMedia = (state: ProjectPackageState): ProjectPackageState => ({
  ...state,
  shotPrompts: reconcileShotTracking(state.shotPrompts.map((shot) => ({
    ...shot,
    imageUrl: `file:///p/media/i/${shot.shot}.png`,
    videoUrl: `file:///p/media/v/${shot.shot}.mp4`,
    ...(shot.voiceoverText ? { voiceoverUrl: `file:///p/media/a/${shot.shot}.mp3` } : {}),
  }))),
});

const removeScene = (run: Run, at: number): Run => {
  const script = scriptOf(run);
  return { ...run, script: { ...script, scenes: script.scenes.filter((_, index) => index !== at) }, shots: remapSceneDrafts(shotsOf(run), remapForRemove(at)) };
};

const madeFor = (shots: ShotPrompt[]) => new Map(shots.filter((s) => s.imageUrl).map((s) => [s.imageUrl!, s]));

test('after a scene is removed, each picture, clip and recording stays on its own line', () => {
  const run = approved(cartoonRun());
  const first = withMedia(applyImport(run, empty()).state);
  const before = madeFor(first.shotPrompts);
  const revised = removeScene(run, 1);
  const preview = previewImport(revised, first);
  const after = applyImport(revised, first).state.shotPrompts;
  const kept = after.length - preview.summary.goneShots.length;
  assert.equal(kept, preview.summary.shots);
  assert.equal(after.length, first.shotPrompts.length, 'the shots the film no longer has are kept until you say so');
  assert.equal(new Set(after.map((s) => s.shot)).size, after.length, 'no number is used twice');
  for (const shot of after) {
    const was = before.get(shot.imageUrl!)!;
    assert.equal(shot.voiceoverText, was.voiceoverText, `shot ${shot.shot} keeps the picture of its own line`);
    assert.equal(shot.videoUrl, was.videoUrl);
    assert.equal(shot.voiceoverUrl, was.voiceoverUrl);
    assert.equal(shot.shotId, was.shotId);
  }
  assert.ok(preview.summary.goneShots.length > 0);
  assert.ok(preview.summary.goneShots.every((entry) => entry.media.includes('picture') && entry.media.includes('clip')));
  const goneIds = new Set(preview.summary.goneShots.map((entry) => first.shotPrompts.find((s) => s.shot === entry.was)!.shotId));
  assert.ok(after.slice(-goneIds.size).every((s) => goneIds.has(s.shotId)), 'they stand after the film');

  const removed = applyImport(revised, first, undefined, [], null, { removeGoneShots: true }).state.shotPrompts;
  assert.equal(removed.length, preview.summary.shots);
  assert.ok(removed.every((s) => !goneIds.has(s.shotId)));
});

test('a rewritten line keeps its place, and its recording is marked old', () => {
  const run = approved(cartoonRun());
  const first = withMedia(applyImport(run, empty()).state);
  const script = scriptOf(run);
  const scenes = script.scenes.map((scene, i) => (i === 0 ? { ...scene, lines: scene.lines.map((line, j) => (j === 0 ? { ...line, text: 'Something completely different is said here.' } : line)) } : scene));
  const revised = { ...run, script: { ...script, scenes } };
  const preview = previewImport(revised, first);
  assert.equal(preview.summary.changedLines.length, 1);
  assert.equal(preview.summary.goneShots.length, 0);
  const number = preview.summary.changedLines[0].shot;
  const after = reconcileShotTracking(applyImport(revised, first).state.shotPrompts);
  const shot = after.find((s) => s.shot === number)!;
  assert.match(shot.voiceoverText!, /completely different/);
  assert.equal(shot.voiceoverUrl, first.shotPrompts.find((s) => s.shot === number)!.voiceoverUrl, 'the recording is kept');
  assert.ok(isRecordingOld(shot));
  assert.deepEqual(after.filter(isRecordingOld).map((s) => s.shot), [number]);
  assert.ok(shotsToRecord(after).some((s) => s.shot === number), 'the narrator records it again');
  assert.ok(!isRecordingOld({ ...shot, voiceoverUrl: 'file:///p/media/a/new.mp3' }), 'a new recording is not old');
});

const packageOf = (text: string) => parseProjectPackage([{ name: '5_Shots.md', text }]);
const block = (n: number, extra: string) => `### Shot ${n}\nshot: ${n}\n${extra}\n`;
const withPicture = (shot: Partial<ShotPrompt>): ProjectPackageState => ({ ...empty(), shotPrompts: [{ shot: 1, prompt: 'old', description: '', characters: [], environment: null, imageUrl: 'file:///p/1.png', ...shot } as ShotPrompt] });

test('an old package without scene headings is still merged by number', () => {
  const state = withPicture({ sceneSlugline: 'INT. HOUSE - DAY' });
  const after = applyProjectPackage(state, packageOf(block(1, 'prompt: new'))).state.shotPrompts;
  assert.equal(after.length, 1);
  assert.equal(after[0].prompt, 'new');
  assert.equal(after[0].imageUrl, 'file:///p/1.png');
});

test('a new shot put in front does not take the picture of the old first shot, and multi-frame numbers follow', () => {
  const state: ProjectPackageState = {
    ...empty(),
    shotPrompts: [
      { shot: 1, prompt: 'a red kite', description: '', characters: [], environment: null, sceneSlugline: 'EXT. ROOF - DAY', sceneShotNumber: 1, imageUrl: 'file:///p/kite.png', multiFrameShotNumbers: [2, null] },
      { shot: 2, prompt: 'a blue door', description: '', characters: [], environment: null, sceneSlugline: 'INT. HALL - DAY', sceneShotNumber: 1, imageUrl: 'file:///p/door.png' },
    ],
  };
  const pkg = packageOf([
    block(1, 'sceneSlugline: EXT. STREET - DAY\nsceneShotNumber: 1\nprompt: a wet street'),
    block(2, 'sceneSlugline: EXT. ROOF - DAY\nsceneShotNumber: 1\nprompt: a red kite'),
    block(3, 'sceneSlugline: INT. HALL - DAY\nsceneShotNumber: 1\nprompt: a blue door'),
  ].join('\n'));
  const after = applyProjectPackage(state, pkg).state.shotPrompts;
  assert.deepEqual(after.map((s) => [s.shot, s.imageUrl ?? null]), [[1, null], [2, 'file:///p/kite.png'], [3, 'file:///p/door.png']]);
  assert.deepEqual(after[1].multiFrameShotNumbers, [3, null]);
});

test('the old-recording mark survives a save, which renames the files', () => {
  const marked = { voiceoverUrl: 'file:///p/media/a/1.mp3', voiceoverText: 'new line', mediaBaseline: { voice: { hash: spokenLineHash('old line'), media: mediaKeyOf('file:///p/media/a/1.mp3') } } };
  const saved = baselineForSavedPaths(marked.mediaBaseline, { voicePath: 'media/audio/voice_1.mp3' });
  assert.ok(isRecordingOld({ ...marked, voiceoverUrl: 'file:///p/media/audio/voice_1.mp3', mediaBaseline: saved }));
});
