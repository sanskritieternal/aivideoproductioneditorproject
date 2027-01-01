// Plan 100: the Setup step is wired into the Project hub and shares the pipeline pages' own state. The hub imports pictures, so node
// cannot load it: the sources are read as text, as stepPanel.test.ts does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8').split('\r\n').join('\n');
const hub = read('src/workspaces/ProjectHubWorkspace.tsx');
const setup = read('src/workspaces/project-hub/SetupPhase.tsx');
const phases = read('src/workspaces/project-hub/phases.ts');
// Creating and opening projects live in the hook the app calls.
const app = read('src/App.tsx') + read('src/hooks/useProjectFile.ts');

test('Setup is the first step of the Project hub and has a description', () => {
  assert.match(phases, /export type ProductionPhase = 'setup' \| 'script'/);
  assert.match(phases, /ALL_PHASES[^\n]*\n\s*\{ id: 'setup', label: 'Setup', icon: SettingsIcon, kind: 'step' \},\n\s*\{ id: 'script'/);
  assert.match(phases, /setup: '[^']+',/);
});

test('the hub renders Setup with the SAME state the pipeline pages use (one value, two views)', () => {
  assert.match(hub, /activePhase === 'setup' && \(\s*<SetupPhase/);
  for (const name of ['referenceImageModel', 'marketingImageModel', 'videoModel', 'imageSize', 'videoDurationSeconds', 'useGeminiContextMemory', 'useFilmingContinuityAutoRefine', 'visionReviewSelection', 'rankingSelection']) {
    assert.match(hub, new RegExp(`${name}=\{${name}\}`), `${name} is passed to Setup as the hub's own state`);
  }
  assert.match(hub, /storyBible=\{storyBible\}\s*\n\s*updateBible=\{updateBible\}/);
});

test('a brand-new project opens on Setup, an old one where it did; creating a project asks for Setup', () => {
  assert.match(hub, /!initialPhase && !storyBible\.script\?\.trim\(\) && shotPrompts\.length === 0 && !storedUiPrefs\.setup\?\.confirmed && allowedPhaseIds\.includes\('setup'\)\) return 'setup'/);
  assert.match(app, /if \(target === 'PROJECT'\) setProjectHubRequestedPhase\('setup'\)/);
  assert.match(app, /setProjectHubRequestedPhase\('script'\);\n\s*\};\n/, 'opening a project from the list still lands on Script');
});

test('the page links to the shared stores instead of keeping copies', () => {
  assert.match(setup, /useGenerationLanes\(kind\)/);
  assert.match(setup, /getSpendSettings\(\)/);
  assert.match(setup, /MusicSourceSelect/);
  assert.match(setup, /updateBible\(\{ voiceSource:/);
  assert.match(setup, /updateBible\(\{ frameMode:/);
  assert.match(setup, /updateBible\(\{ videoResolution:/);
});

test('every long model list has a search box: the Setup page and the three pipeline dropdowns', () => {
  assert.match(setup, /SearchSelect/);
  for (const page of ['ConceptPhase', 'StoryboardPhase', 'FilmingPhase']) {
    assert.match(read(`src/workspaces/project-hub/${page}.tsx`), /<ModelDropdownBody options=\{/, `${page} lists its models through the search box`);
  }
});

test('the Autonomous run gets the pause rule from the hub prefs, and the Setup page starts it', () => {
  const hook = read('src/hooks/useAutonomousRun.ts');
  assert.match(hook, /beforeStep: \(step\) =>/);
  assert.match(hook, /shouldPauseBefore\(mode, step\)/);
  assert.match(hub, /onRunAutonomous=\{onRunAutonomous\}/);
  // The Setup page starts it in the background with the desktop app, else in this window; both get the pause rule (plan 109).
  assert.match(app, /onRunAutonomous=\{\(paths\) => \{ void \(inBackground \? remoteAutonomous\.run\(paths\) : autonomousRun\.run\(paths\)\); \}\}/);
  assert.match(read('src/hooks/useRemoteAutonomous.ts'), /pauseBefore: STEPS\.filter\(\(\[, paid\]\) => shouldPauseBefore\(mode, \{ paid \}\)\)/);
});

test('picture size, seconds and aspect ratio are saved with the project', () => {
  assert.match(hub, /imageSize,\s*\n\s*videoSeconds: videoDurationSeconds,\s*\n\s*aspectRatio: referenceAspectRatio,/);
  assert.match(hub, /keepStoredSecondsRef/);
});

test('a long shot is filmed as chained clips only when the project asks for it, one clip at a time, and a failure puts the earlier clip back', () => {
  const films = read('src/workspaces/project-hub/useShotVideoGeneration.ts');
  assert.match(films, /if \(!storyBible\.chainLongShots\) return null;/);
  assert.match(films, /planLongShot\(getVideoDurationConfig\(videoModel\), wantedSeconds\(shot, Number\(videoDurationSeconds\) \|\| 5\)\)/);
  assert.match(films, /const plan = options\?\.segment \? null : longShotPlanFor\(shotNumber\);/);
  assert.match(films, /generateShotVideoOnce\(shotNumber, run, \{ \.\.\.options, segment: \{ seconds: plan\.segments\[index\], startFrameUrl, index, count: plan\.segments\.length \} \}\)/);
  assert.match(films, /if \(!ok\) \{ restore\(\); return false; \}/);
  assert.match(films, /await pickChainFrame\(made\)/);
  assert.match(films, /joinChainedClips\(pieces, plan\.total\)/);
  assert.match(setup, /updateBible\(\{ chainLongShots: !storyBible\.chainLongShots \}\)/);
  assert.match(read('electron/main.js'), /ipcMain\.handle\('media:joinClips'/);
  assert.match(read('electron/preload.js'), /joinClips: \(payload\) => ipcRenderer\.invoke\('media:joinClips', payload\)/);
});

test('the Autonomous run has pause-on-problem and the finishing tools, wired through the hub', () => {
  const tools = read('src/services/projectAgentTools.ts');
  for (const name of ['project_record_narration', 'project_build_soundtrack', 'project_assemble_rough_cut']) assert.match(tools, new RegExp(`name: '${name}'`));
  assert.match(hub, /recordNarration: async \(\{ check, isCancelled \}\)/);
  assert.match(hub, /assembleRoughCut: async \(\{ check \}\)/);
  assert.match(hub, /buildSoundtrack: async \(\{ check, isCancelled \}\)/);
  assert.match(read('src/hooks/useAutonomousRun.ts'), /onProblem: async \(problem\)/);
  assert.match(hub, /stopOnRateLimit: setupPrefs\.limitHitMode === 'stop'/);
});

test('the final render step and per-project numbers are wired', () => {
  assert.match(read('src/services/projectAgentTools.ts'), /name: 'project_render_final_video'/);
  assert.match(read('src/services/autonomousProject.ts'), /'project_render_final_video'/);
  assert.match(hub, /renderFinalVideo: async \(\{ check \}\)/);
  assert.match(hub, /setProjectLanes\(setupPrefs\.lanes \|\| \{\}, \(next\) => updateSetupPrefs\(\{ lanes: next \}\)\)/);
  assert.match(setup, /only for this project/);
});
