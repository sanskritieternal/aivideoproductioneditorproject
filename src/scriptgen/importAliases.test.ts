// Step 7 imports the package with the same preset aliases the check of step 5 and the export use (Library > Shot presets > Replace). A shot that holds
// "golden_hour" (not an app lighting id) and an alias to the app's "golden" must reach the project as "golden", not as an id the editor cannot find.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { applyImport, previewImport } from './importStep.ts';
import { packageFiles } from './package.ts';
import { emptyDraft, shotPlan, shotsOf, withShots } from './shots.ts';
import { scriptedRun } from './testRun.ts';
import type { ProjectPackageState } from '../services/projectPackage.ts';
import type { Run } from './types.ts';

const ALIASES = { golden_hour: 'golden' };
const emptyState = (): ProjectPackageState => ({ storyBible: { title: '' } as ProjectPackageState['storyBible'], references: [], shotPrompts: [], sceneWall: null });

/** A run with every narrated shot written, each lit with "golden_hour" (an id the app does not have). */
const runWithUnknownLighting = (): Run => {
  const run = scriptedRun();
  const shots = shotsOf(run);
  const drafts = { ...shots.drafts };
  for (const s of shotPlan(run).filter((entry) => entry.kind === 'narrated')) {
    drafts[s.key] = { ...emptyDraft(), action: `Action of ${s.label}.`, prompt: 'wide shot, Meera in a red scarf on a rooftop, soft light, 3D family animation', keyMessage: 'Key', cameraAngle: 'wide, eye level',
      shotType: 'medium', lighting: 'golden_hour', movement: 'dolly-in', motionPrompt: 'Slow push in.', sfx: 'Wind in the air.', transition: 'CROSS_FADE' };
  }
  return { ...withShots(run, { ...shots, drafts }), approved: [1, 2, 3, 4, 5] };
};

/** The lighting id of each shot that has one (the title, banner and end cards have none). */
const lightingOf = (state: ProjectPackageState) => state.shotPrompts.map((shot) => (shot as { lightingPresetId?: string }).lightingPresetId).filter(Boolean);

test('the files of the package carry the replaced id when the aliases are given, and the shot\'s own id when they are not', () => {
  const run = runWithUnknownLighting();
  const shotsFile = (aliases?: Record<string, string>) => packageFiles(run, aliases).find((file) => file.name === '5_Shots.md')!.text;
  assert.match(shotsFile(ALIASES), /lightingPresetId: golden\n/);
  assert.doesNotMatch(shotsFile(ALIASES), /golden_hour/);
  assert.match(shotsFile(), /lightingPresetId: golden_hour\n/);
});

test('without the aliases the shots reach the project with the id the app does not have', () => {
  const lighting = lightingOf(applyImport(runWithUnknownLighting(), emptyState()).state);
  assert.ok(lighting.length > 0);
  assert.ok(lighting.every((id) => id === 'golden_hour'), lighting.join(', '));
});

test('with the Library\'s aliases the shots reach the project with the replaced id', () => {
  const run = runWithUnknownLighting();
  assert.deepEqual(previewImport(run, emptyState(), ALIASES).warnings.filter((warning) => /matches no preset/.test(warning)), []);
  const lighting = lightingOf(applyImport(run, emptyState(), ALIASES).state);
  assert.ok(lighting.length > 0);
  assert.ok(lighting.every((id) => id === 'golden'), lighting.join(', '));
});

test('an alias that points to an id the app does not have is not used', () => {
  const lighting = lightingOf(applyImport(runWithUnknownLighting(), emptyState(), { golden_hour: 'not-a-preset' }).state);
  assert.ok(lighting.every((id) => id === 'golden_hour'), lighting.join(', '));
});

test('the step 7 page hands the Library\'s aliases to the preview and to the import, as step 5 and the export do', () => {
  const page = readFileSync(new URL('../workspaces/script-generator/ImportStep.tsx', import.meta.url), 'utf8');
  assert.match(page, /previewImport\(run, state, aliases, extras\)/);
  assert.match(page, /applyImport\(run, into, aliases, extras, channel, \{ removeGoneShots: removing \}\)/);
  assert.doesNotMatch(page, /previewImport\(run, state, undefined/);
  assert.doesNotMatch(page, /applyImport\(run, into, undefined/);
});
