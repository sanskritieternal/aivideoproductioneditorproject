// WP-28: the series choices reach the episode project (audit F-0073, F-0074, F-0076, F-0077, F-0078).
import assert from 'node:assert/strict';
import test from 'node:test';
import type { StoryBible } from '../types';
import { continuityProtocolBlock } from './blueprint.ts';
import { carriedLookFor, castForEpisode } from './episodeCast.ts';
import { reviewPrompt, reviewStoryboard } from './reviews.ts';
import { buildEpisodeProject, chooseEpisodeFolder } from './sendEpisode.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';
import { scriptPrompt } from './seriesAi.ts';
import { setupToProject } from './setupMap.ts';
import type { CastMember, Series, SeriesSetup } from './types.ts';

const empty: StoryBible = { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' };
const NOW = '2026-12-30T10:00:00.000Z';
const meera = (more: Partial<CastMember> = {}): CastMember => ({ id: 'm', kind: 'character', name: 'Meera', description: 'a young woman', looks: [{ id: 'day', name: 'Day', clothes: 'yellow kurta' }, { id: 'hurt', name: 'Hurt', clothes: 'torn kurta' }, { id: 'old', name: 'Old', clothes: 'white sari' }], ...more });
const series = (setup: SeriesSetup = {}, more: Partial<Series> = {}, cast: CastMember[] = [meera()]): Series => ({ ...newSeries('S', { setup, cast, seasons: [newSeason(1, [newEpisode({ id: 'e1', script: 'Meera walks.', looks: [{ castId: 'm', lookId: 'hurt', fromScene: 3 }] }), newEpisode({ id: 'e2', script: 'Meera sits.' })])] }, NOW), ...more });

test('a 16:9 series is not a vertical micro drama: project, script question and review (F-0073)', () => {
  const wide = series({ format: '16:9' });
  const made = buildEpisodeProject(wide, 'e1', empty, NOW);
  assert.equal(made.storyBible.productionFormat, undefined);
  assert.notEqual(made.storyBible.projectType, 'micro-drama');
  assert.match(made.storyBible.productionGuidelines, /16:9/);
  assert.doesNotMatch(made.storyBible.productionGuidelines, /9:16|[Vv]ertical/);
  assert.doesNotMatch(scriptPrompt(wide, 'e1'), /micro drama|[Vv]ertical|9:16/);
  assert.match(scriptPrompt(wide, 'e1'), /16:9/);
  assert.doesNotMatch(reviewPrompt('script', wide, wide.seasons[0].episodes[0], 'x'), /micro drama/);
  const shots = [{ shot: 1, description: 'x', clipSeconds: 8 }] as never;
  assert.ok(!reviewStoryboard(wide, made.storyBible, shots).some((entry) => /format/i.test(entry.evidence)));
  assert.ok(reviewStoryboard(wide, { ...made.storyBible, productionFormat: 'microdrama' }, shots).some((entry) => entry.level === 'must' && /16:9/.test(entry.effect + entry.fix)));
});

test('a vertical series stays a micro drama', () => {
  for (const setup of [{}, { format: '9:16' }]) {
    const made = buildEpisodeProject(series(setup), 'e1', empty, NOW);
    assert.equal(made.storyBible.productionFormat, 'microdrama');
    assert.match(made.storyBible.productionGuidelines, /Vertical 9:16/);
    assert.match(scriptPrompt(series(setup), 'e1'), /micro drama[\s\S]*Vertical 9:16/);
  }
});

test('the series folder is chosen once and each episode gets its own folder inside it (F-0074)', async () => {
  let asked = 0;
  const pick = async () => { asked += 1; return 'F:\\Shows'; };
  const first = await chooseEpisodeFolder(series(), 'e1', pick);
  assert.deepEqual(first, { folder: 'F:\\Shows\\S01E01 - Episode 1', seriesFolder: 'F:\\Shows' });
  const next = await chooseEpisodeFolder(series({}, { folder: first!.seriesFolder }), 'e2', pick);
  assert.deepEqual(next, { folder: 'F:\\Shows\\S01E02 - Episode 2' });
  assert.equal(asked, 1);
  assert.deepEqual(await chooseEpisodeFolder(series({}, { folder: 'F:\\Shows' }), 'e1', async () => 'D:\\Other', { other: true }), { folder: 'D:\\Other' });
  assert.equal(await chooseEpisodeFolder(series(), 'e1', async () => null), null);
});

test('every voice, chaining and music choice reaches the episode project (F-0076)', () => {
  const built = (setup: SeriesSetup) => buildEpisodeProject(series(setup), 'e1', empty, NOW);
  assert.equal(built({ voiceMode: 'No voice' }).storyBible.voiceSource, 'none');
  assert.equal(built({ voiceMode: 'Video model speaks' }).storyBible.voiceSource, 'model');
  assert.equal(built({ voiceMode: 'Recorded voiceover' }).storyBible.voiceSource, 'provider');
  assert.equal(built({ voiceMode: 'Automatic' }).storyBible.voiceSource, 'auto');
  assert.equal(built({ frameChaining: true }).storyBible.frameMode, 'auto-chain');
  assert.equal(built({ frameChaining: false }).storyBible.frameMode, 'manual');
  assert.equal(built({ oneVoicePerCharacter: true }).storyBible.dialogueVoice, 'auto');
  assert.equal(built({ oneVoicePerCharacter: false }).storyBible.dialogueVoice, 'speaks');
  assert.match(built({ narrator: 'Off-screen narrator' }).storyBible.productionGuidelines, /one off-screen narrator[\s\S]*Film a 480p|Film a 480p[\s\S]*one off-screen narrator/);
  assert.match(built({ narrator: 'Off' }).storyBible.productionGuidelines, /No off-screen narrator/);
  assert.deepEqual((['None', 'Auto-pick', 'Own file', 'Generate'] as const).map((music) => setupToProject({ music }).musicSource), ['none', 'model', 'none', 'cues']);
  assert.equal(setupToProject({}).musicSource, undefined);
});

test('the look a character ended with starts the next episode (F-0077)', () => {
  const made = buildEpisodeProject(series(), 'e2', empty, NOW);
  assert.equal(made.storyBible.seriesEpisode!.locks[0].state, 'Hurt');
  assert.equal(made.references[0].outfits![0].name, 'Hurt');
  assert.match(scriptPrompt(series(), 'e2'), /Look: Hurt/);
  assert.match(continuityProtocolBlock(series(), 'e2'), /\(Hurt\)/);
});

test('a time skip reaches the project, the locks, the script question and the review (F-0078)', () => {
  const skipped = series({}, {}, [meera({ imageUrl: 'young.png', imagePrompt: 'portrait', profile: { baseAge: 25, characterSheetUrl: 'sheet.png' }, stages: [{ id: 's', fromEpisodeId: 'e2', age: '60', descriptionAdd: 'white hair', lookIds: ['old'], imageUrl: 'old.png' }] })]);
  const made = buildEpisodeProject(skipped, 'e2', empty, NOW);
  const reference = made.references[0];
  assert.equal(reference.description, 'a young woman, aged 60, white hair');
  assert.equal(reference.prompt, 'portrait, aged 60, white hair');
  assert.equal(reference.imageUrl, 'old.png');
  assert.equal(reference.baseAge, 60);
  assert.equal(reference.characterSheetUrl, undefined);
  assert.deepEqual(reference.outfits!.map((outfit) => outfit.name), ['Old'], 'the stage overrules the carried look');
  assert.equal(carriedLookFor(skipped, 'e2', 'm'), undefined);
  assert.equal(made.storyBible.seriesEpisode!.locks[0].state, 'Old');
  assert.match(scriptPrompt(skipped, 'e2'), /aged 60[\s\S]*Look: Old/);
  assert.match(reviewPrompt('script', skipped, skipped.seasons[0].episodes[1], 'x'), /aged 60/);
  assert.equal(buildEpisodeProject(skipped, 'e1', empty, NOW).references[0].imageUrl, 'young.png');
});

test('a look the owner chose is kept inside a stage', () => {
  const skipped = series({}, {}, [meera({ stages: [{ id: 's', lookIds: ['old'] }] })]);
  skipped.seasons[0].episodes[1].looks = [{ castId: 'm', lookId: 'day', fromScene: 1 }];
  assert.equal(buildEpisodeProject(skipped, 'e2', empty, NOW).storyBible.seriesEpisode!.locks[0].state, 'Day');
});

test('a time skip preserves the base wardrobe and applies the selected stage age and outfit', () => {
  for (const age of [1, 8, 15, 60]) {
    for (const baseReferenceMode of ['auto', 'neutral', 'outfit'] as const) {
      const cast = meera({
        profile: { baseReferenceMode, baseAge: 30 },
        stages: [{ id: 's', age: String(age), lookIds: ['day'], imageUrl: 'stage.png' }],
      });
      const ref = buildEpisodeProject(series({}, {}, [cast]), 'e2', empty, NOW).references[0];
      assert.equal(ref.baseReferenceMode, baseReferenceMode);
      assert.equal(ref.baseAge, age);
      assert.equal(ref.imageUrl, 'stage.png');
      assert.equal(ref.outfits?.[0].name, 'Day');
    }
  }
});

test('without stages or carried looks the cast is the series cast itself', () => {
  const plain = series();
  plain.seasons[0].episodes[0].looks = [];
  const seen = castForEpisode(plain, 'e2');
  assert.equal(seen.cast[0], plain.cast[0]);
  assert.deepEqual(seen.episode.looks, []);
});
