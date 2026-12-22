/**
 * Plan 96 stage 5: the Filming page was rebuilt on the calm parts (action bar, setup chips, a folded
 * drawer with four tabs). Every control the page had before must still be in its source. A lost
 * control fails here. The list was taken from the page before the rebuild.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SETUP_CHIP_TARGETS, setupTargetForChip } from './setupReveal.ts';

const source = readFileSync(fileURLToPath(new URL('./FilmingPhase.tsx', import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

const count = (text: string) => source.split(text).length - 1;

test('every panel that was in the Filming bar is still rendered exactly once', () => {
  for (const tag of ['<BatchControls ', '<AudioPolicyPanel ', '<MusicSourcePanel ', '<ShotReviewButton ', '<CuePlanPanel ', '<QaPanel ', '<DialogueRoutePanel ', '<NarratorPanel ', '<RankingWeightsPanel', '<FrameModeSwitch ', '<ResolutionSelect', '<PromptPreview', '<ShotTile ']) {
    assert.ok(count(tag) >= 1, `${tag} is missing from FilmingPhase`);
  }
  for (const tag of ['<BatchControls ', '<AudioPolicyPanel ', '<MusicSourcePanel ', '<ShotReviewButton ', '<CuePlanPanel ', '<QaPanel ', '<DialogueRoutePanel ', '<NarratorPanel ', '<FrameModeSwitch ']) {
    assert.equal(count(tag), 1, `${tag} must be rendered once`);
  }
});

test('the film bar and the setup chips are built on the calm parts', () => {
  assert.match(source, /<ActionBar title="Principal Photography"/);
  assert.match(source, /<SetupChips chips=\{setupChips\}/);
  assert.match(source, /Next: Review/);
  assert.match(source, /setActivePhase\('review'\)/);
  assert.match(source, /setActivePhase\('director'\)/, 'the Director chip still opens the Director page');
  assert.match(source, /renderSceneStrip\('filming'\)/);
});

test('the Review grid button lives in the Checks tab and is named Open Review grid', () => {
  const checks = source.slice(source.indexOf('id="fl-pane-checks"'));
  assert.match(checks, /<ShotReviewButton label="Open Review grid"/);
  const bar = source.slice(source.indexOf('<ActionBar '), source.indexOf('</ActionBar>'));
  assert.ok(!bar.includes('ShotReviewButton'), 'the film bar must not hold the Review grid button');
});

test('the film bar holds one batch control and no second filled button', () => {
  const bar = source.slice(source.indexOf('<ActionBar '), source.indexOf('</ActionBar>'));
  assert.equal(bar.split('<BatchControls ').length - 1, 1);
  assert.ok(!bar.includes('app-primary'), 'the one filled main button comes from the batch controls');
});

test('the drawer has the four tabs and keeps every pane mounted', () => {
  for (const label of ['Model & frames', 'Voice & dialogue', 'Sound & music', 'Checks']) assert.ok(source.includes(`label: '${label}'`), `tab ${label}`);
  for (const id of ['model', 'voice', 'sound', 'checks']) assert.ok(source.includes(`id="fl-pane-${id}"`), `pane ${id}`);
  // a running recording or check lives inside a panel, so a tab change must hide it, not unmount it
  assert.equal(count('hidden={setupTab !== '), 4);
});

test('every setting of the model and frames tab is still there', () => {
  for (const text of [
    'Video Model:', 'Seconds:', 'Voice:', 'Characters on screen:',
    'aria-label="Voice source for this project"', 'aria-label="Dialogue voice for this project"',
    'Motion ref required', 'O3 ref video enabled', 'Voiceover required', 'Audio optional',
    'setIsFilmingModelDropdownOpen', 'setVideoModel(option.id)', 'setVideoDurationSeconds(Number(e.target.value) || 5)',
    'data-testid="hub-project-resolution"', 'ariaLabel="Project video resolution"', 'A shot can choose its own under its voiceover text.',
    'Persona:', 'All Personas', 'setShotPersonaFilter',
    'Bind Elements', 'Use Reference Video', 'Multi-shot: one line per segment (optional)', 'Negative prompt (V3)', 'title="CFG scale (V3)"', 'Voice IDs (comma-separated, V3 optional)',
    'No camera motion', '24fps', '25fps', '48fps', '50fps', 'Draft', 'Upsample Prompt', 'Veo Elements', 'Bind Concept Refs (max 3)', 'Elements: one per line or comma-separated',
    'LTX Audio', 'LTX 2.3', 'P-Video',
  ]) assert.ok(source.includes(text), `lost control or text: ${text}`);
});

test('every setting of the continuity and context memory section is still there', () => {
  for (const text of [
    'aria-label="Reference ranking model for this project"', 'aria-label="Vision review model for this project"',
    'writeRankingDefault(rankingSelection)', 'writeVisionReviewDefault(visionReviewSelection)', 'Use as default for all projects',
    'Gemini Context Memory', 'Auto-rank filming refs', 'Self-refine filmed continuity (up to 2 extra films per shot)',
    'setUseGeminiContextMemory', 'setUseFilmingContinuityAutoRefine',
    'Run Continuity Review', 'Review all takes', 'Re-Film Drift Queue', 'handleRunGeminiContinuityReview', 'handleReviewShotVideos', 'handleRefilmContinuityPriorityShots',
  ]) assert.ok(source.includes(text), `lost control or text: ${text}`);
});

test('the shot grid and the inspector are still there', () => {
  for (const text of ['<WindowedGrid', 'shot-page__inspector', 'aria-label="Previous shot"', 'aria-label="Next shot"', 'Film Shot', 'Re-Film',
    'No shots match this persona filter.', 'No storyboard shots available.', 'handleGenerateShotVideo', 'handleGenerateMotionPrompt']) {
    assert.ok(source.includes(text), `lost control or text: ${text}`);
  }
});

test('the hidden-when-off rule is kept: filming tools show only when generation is on', () => {
  const sound = source.slice(source.indexOf('id="fl-pane-sound"'), source.indexOf('id="fl-pane-checks"'));
  assert.match(sound, /canGenerateFilming \?/);
  const voice = source.slice(source.indexOf('id="fl-pane-voice"'), source.indexOf('id="fl-pane-sound"'));
  assert.match(voice, /canGenerateFilming \?/);
});

test('plan 96 follow-up: every setup chip opens the drawer on its tab and focuses its control', () => {
  for (const id of ['model', 'seconds', 'cost', 'resolution', 'frames', 'voice', 'characters', 'memory']) {
    assert.ok(setupTargetForChip(id), `chip ${id} has a target`);
  }
  assert.equal(setupTargetForChip('seconds')?.tab, 'model');
  assert.equal(setupTargetForChip('memory')?.target, 'filming.setup.contextMemory');
  assert.equal(setupTargetForChip('director'), null, 'the Director chip opens the Director page, not the drawer');
  // each target id is on a control in the source, and the chips go through the map
  for (const target of Object.values(SETUP_CHIP_TARGETS)) {
    assert.ok(source.includes(`data-automation-id="${target.target}"`), `no control carries ${target.target}`);
  }
  assert.match(source, /setupTargetForChip\(id\)/);
  assert.match(source, /openSetup\(target\?\.tab \|\| 'model', target\?\.target\)/);
});

test('the section that holds a control is opened by its chip, so Context memory shows the Continuity section', () => {
  assert.match(source, /data-automation-id="filming\.setup\.continuity"/);
  const continuity = source.slice(source.indexOf('data-automation-id="filming.setup.continuity"'));
  assert.ok(continuity.indexOf('data-automation-id="filming.setup.contextMemory"') > 0, 'the memory control sits inside the Continuity section');
});

test('automation can reach the drawer: ids on the drawer, the four tabs and the four panes', () => {
  assert.match(source, /data-automation-id="filming\.setup\.drawer"/);
  assert.match(source, /data-automation-id=\{`filming\.setup\.tab\.\$\{tab\.id\}`\}/);
  for (const id of ['model', 'voice', 'sound', 'checks']) assert.ok(source.includes(`data-automation-id="filming.pane.${id}"`), `pane ${id}`);
  // the panels the sound and checks tabs hold carry their own ids, so a hidden pane is still found by id
  const panelIds = ['audio.policy.panel', 'music.source.panel'];
  for (const id of panelIds) {
    const file = readFileSync(fileURLToPath(new URL(`../../components/${id.startsWith('audio') ? 'AudioPolicyPanel' : 'MusicSourcePanel'}.tsx`, import.meta.url)), 'utf8');
    assert.ok(file.includes(`data-automation-id="${id}"`), id);
  }
});
