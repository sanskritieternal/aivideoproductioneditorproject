// Plan 108, stage 2: the series Setup and how it reaches a new episode project.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { StoryBible } from '../types';
import { buildEpisodeProject, episodeLink } from './sendEpisode.ts';
import { newEpisode, newSeason, newSeries } from './series.ts';
import { changedOnProject, cleanSetup, resolveSetup, setSetupValue, setupIsEmpty, setupSource, setupToProject, SETUP_FIELDS } from './setupMap.ts';
import { SETUP_KEYS } from './typesExtra.ts';
import { addPin, setUse } from './worldbook.ts';

const empty: StoryBible = { logline: '', characters: [], plotBeats: '', script: '', productionGuidelines: '' };
const NOW = '2026-12-26T10:00:00.000Z';

test('every setup key has a field on the page, and the other way round', () => {
  assert.deepEqual([...SETUP_FIELDS.map((field) => field.key)].sort(), [...SETUP_KEYS].sort());
});

test('inheritance: the episode wins over the series; the source is named; an unset key is left to the app or your defaults', () => {
  const series = newSeries('S', { setup: { videoResolution: '720p', quality: 'draft' } }, NOW);
  const episode = newEpisode({ setupOverride: { videoResolution: '1080p' } });
  assert.deepEqual(resolveSetup(series, episode), { videoResolution: '1080p', quality: 'draft' });
  assert.equal(setupSource('videoResolution', series, episode), 'episode');
  assert.equal(setupSource('quality', series, episode), 'series');
  assert.equal(setupSource('music', series, episode), 'you');
  assert.equal(setupIsEmpty(series.setup), false);
  assert.equal(setupIsEmpty({}), true);
  assert.deepEqual(setSetupValue({ quality: 'draft' }, 'quality', ''), {});
  assert.deepEqual(cleanSetup({ quality: 'final', junk: 1, language: '' }), { quality: 'final' });
});

test('series values become the saved fields of a project, using the words of the project Setup page', () => {
  const made = setupToProject({ language: 'hi', filmLook: 'Cold realism', videoResolution: '720p', imageModel: 'veo-studio-image', videoModel: 'veo-3.1-lite', imageResolution: '4K', clipSeconds: '8', format: '9:16', contextMemory: false, autoFixContinuity: true, quality: 'final', exportTarget: 'shorts', autonomous: true, pauseRule: 'spend' });
  assert.equal(made.bible.projectLanguage, 'hi'); assert.equal(made.bible.selectedStyle, 'Cold realism'); assert.equal(made.bible.videoResolution, '720p');
  assert.deepEqual(made.hub, { referenceImageModel: 'veo-studio-image', videoModel: 'veo-3.1-lite', imageSize: '4K', videoSeconds: 8, aspectRatio: '9:16', useGeminiContextMemory: false, useStoryboardContinuityAutoRefine: true, useFilmingContinuityAutoRefine: true });
  assert.deepEqual(made.setup, { qualityPreset: 'final', exportTarget: 'shorts', runMode: 'autonomous', pauseMode: 'spend' });
  assert.deepEqual(setupToProject({}), { bible: {}, setup: {}, hub: {} });
  assert.equal(setupToProject({ clipSeconds: 'auto', imageResolution: '9K', quality: 'weird' }).hub.videoSeconds, undefined);
  assert.equal(setupToProject({ quality: 'weird' }).setup.qualityPreset, undefined);
});

test('what the owner changed on the project is found, so an update never overwrites it', () => {
  assert.deepEqual(changedOnProject({ quality: 'draft', videoResolution: '480p' }, { quality: 'final', videoResolution: '480p', music: 'Own file' }), ['quality']);
  assert.deepEqual(changedOnProject(undefined, { quality: 'final' }), []);
});

test('a new episode project gets the setup, and the world it uses; the link keeps both', () => {
  let series = newSeries('The Iron Crown', { setup: { language: 'en', videoResolution: '720p', pauseRule: 'step' }, seasons: [newSeason(1, [newEpisode({ id: 'e1', script: 'Maren in Winterhold.' })])] }, NOW);
  series.worldbook = { ...series.worldbook, universeName: 'Iron Crown', mapRegions: [{ id: 'r1', name: 'Winterhold', kind: 'city', summary: 's', climate: '', terrain: '', x: 1, y: 1, color: '#fff', notes: '', factionIds: [] }] };
  series = { ...series, worldbook: addPin(series.worldbook, { x: 30, y: 40, entryKind: 'region', entryId: 'r1' }) };
  series = { ...series, seasons: [{ ...series.seasons[0], episodes: [setUse(series.seasons[0].episodes[0], 'regions', 'r1', true)] }] };
  const made = buildEpisodeProject(series, 'e1', { ...empty, worldbuilding: undefined }, NOW);
  assert.equal(made.storyBible.projectLanguage, 'en');
  assert.equal(made.storyBible.videoResolution, '720p');
  assert.equal(made.setup.setup.pauseMode, 'step');
  const link = episodeLink(series, 'e1', 'draft', NOW);
  assert.equal(link.worldSlice?.mapRegions[0].id, 'series-r1');
  assert.equal(link.setup?.pauseRule, 'step');
  const plain = newSeries('P', { seasons: [newSeason(1, [newEpisode({ id: 'e1', script: 'x' })])] }, NOW);
  const link2 = episodeLink(plain, 'e1', 'draft', NOW);
  assert.equal(link2.worldSlice, undefined); assert.equal(link2.setup, undefined);
});

test('the folder of an episode: S01E03 - Title inside the series folder, a remake gets its own', async () => {
  const { episodeFolderName, episodeFolderPath } = await import('./sendEpisode.ts');
  const series = newSeries('Iron', { folder: 'F:\\Series\\Iron Crown\\', seasons: [newSeason(1, [newEpisode({ id: 'a', title: 'The Gate' }), newEpisode({ id: 'b', title: 'Ash: on/the "Water"?' })]), newSeason(2, [newEpisode({ id: 'c', title: '' })])] }, NOW);
  assert.equal(episodeFolderName(series, 'a'), 'S01E01 - The Gate');
  assert.equal(episodeFolderName(series, 'b'), 'S01E02 - Ash on the Water');
  assert.equal(episodeFolderName(series, 'c'), 'S02E01 - Episode 3');
  assert.equal(episodeFolderPath(series, 'a'), 'F:\\Series\\Iron Crown\\S01E01 - The Gate');
  assert.equal(episodeFolderPath({ ...series, folder: '/home/me/series' }, 'a'), '/home/me/series/S01E01 - The Gate');
  assert.equal(episodeFolderPath({ ...series, folder: undefined }, 'a'), '');
  assert.equal(episodeFolderName({ ...series, folderPattern: 'Ep {episode} {title}' }, 'a'), 'Ep 01 The Gate');
  const sent = { ...series, seasons: [{ ...series.seasons[0], episodes: [{ ...series.seasons[0].episodes[0], sends: [{ at: NOW, stage: 'draft' as const, projectPath: 'x', projectName: 'x', fingerprint: '' }] }, series.seasons[0].episodes[1]] }, series.seasons[1]] };
  assert.equal(episodeFolderName(sent, 'a'), 'S01E01 - The Gate (remake 1)');
});

test('a folder name with no placeholder still gives each episode its own folder (APP-1139)', async () => {
  const { episodeFolderName, patternSeparatesEpisodes } = await import('./sendEpisode.ts');
  const series = { ...newSeries('Iron', { seasons: [newSeason(1, [newEpisode({ id: 'a', title: 'The Gate' }), newEpisode({ id: 'b', title: 'Ash' })])] }), folderPattern: 'QA Realm' };
  assert.equal(patternSeparatesEpisodes('QA Realm'), false);
  assert.equal(patternSeparatesEpisodes('S{season}E{episode} - {title}'), true);
  assert.equal(episodeFolderName(series, 'a'), 'QA Realm - S01E01');
  assert.equal(episodeFolderName(series, 'b'), 'QA Realm - S01E02');
  assert.equal(episodeFolderName({ ...series, folderPattern: 'Film {title}' }, 'a'), 'Film The Gate');
});

test('the amount per episode reaches the episode project as its own limit (audit F-0075)', () => {
  assert.equal(setupToProject({ limitSpending: true, amountPerEpisode: 5 }).setup.spendLimit, 5);
  assert.equal(setupToProject({ limitSpending: false, amountPerEpisode: 5 }).setup.spendLimit, undefined);
});
