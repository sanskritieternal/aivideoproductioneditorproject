// The places that replaced project work without a word (audit F-0004, 0051, 0056, 0061, 0063, 0089).
// They live inside very large components, so these read the source.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const hub = read('workspaces/ProjectHubWorkspace.tsx');

test('Next: Storyboard only changes the page', () => {
  const concept = read('workspaces/project-hub/ConceptPhase.tsx');
  assert.doesNotMatch(concept, /void handleGenerateStoryboard\(\)/);
});

test('a new shot list asks first, keeps a copy and merges into the newest list', () => {
  assert.match(hub, /if \(replaced\.length > 0\) \{[\s\S]{0,1200}confirmAction\(question[\s\S]{0,200}keepReplacedCopy\(projectPath, 'shot-list'/);
  assert.match(hub, /\(latest\) => mergeShotsIntoScenes\(latest, nextShotPrompts/);
});

test('an inpainted picture becomes a version of its shot', () => {
  assert.match(hub, /onApply=\{\(url, shotId\) => setShotPrompts\([^\n]*applyShotVersion\(s, url, null\)/);
});

test('PDF to Moodboard, Generate Outfits and marketing pictures keep what is there', () => {
  assert.match(read('workspaces/project-hub/useMoodboard.ts'), /confirmAction\('This project already has a script/);
  assert.match(read('workspaces/project-hub/useConceptPhase.ts'), /chooseAction\([\s\S]{0,400}extraLabel: 'Add'/);
  assert.match(read('components/ExtraAssetsSection.tsx'), /onChange\(\(latest\) =>/);
});
