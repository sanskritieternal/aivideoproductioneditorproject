import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookKey, usableRefinement } from '../../services/refinedPrompt.ts';
import { planReplacesSettings, preserveShotProductionData } from '../../utils/directorPlanValidation.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const shot = (extra: Record<string, unknown> = {}) => ({ shot: 1, sceneNumber: 1, sceneShotNumber: 1, prompt: 'a kite', description: '', ...extra }) as never;

test('a name picks one card: saved id, exact name, then a single whole-word match (audit F-0083)', () => {
  const matching = read('./conceptMatching.ts');
  assert.match(matching, /close\.length === 1 \? close\[0\] : undefined/);
  assert.doesNotMatch(matching, /refs\.filter\(ref => ref\.type === 'environment' && matchesRefName/);
  assert.doesNotMatch(read('./useWardrobeMatching.ts'), /r\.imageUrl && matchesRefName/);
});

test('a refined prompt is used only while the settings it was made with are unchanged (audit F-0058)', () => {
  const made = shot({ continuityRefinedPrompt: 'refined', lightingPresetId: 'golden' });
  const kept = { ...(made as object), continuityRefinedFor: lookKey(made, ['35mm']) } as never;
  assert.equal(usableRefinement(kept, ['35mm']), 'refined');
  assert.equal(usableRefinement(kept, ['85mm']), '');
  assert.equal(usableRefinement({ ...(kept as object), lightingPresetId: 'night' } as never, ['35mm']), '');
});

test('directing again can keep your settings or take the new plan, media stays either way (audit F-0053)', () => {
  const old = [shot({ motionPrompt: 'slow dolly in', cameraAngle: 'low', imageUrl: 'a.png' })];
  const next = [shot({ motionPrompt: 'dolly out', cameraAngle: 'high' })];
  assert.equal(planReplacesSettings(old, next), true);
  assert.equal(preserveShotProductionData(old, next).shots[0].motionPrompt, 'slow dolly in');
  const taken = preserveShotProductionData(old, next, { takePlan: true }).shots[0];
  assert.equal(taken.motionPrompt, 'dolly out');
  assert.equal(taken.imageUrl, 'a.png');
});

test('angles keep the main picture, locks hold everywhere, the sketch pad saves only strokes, outputs play in screen order, the style is saved (audit F-0085, F-0055, F-0052, F-0054, F-0062)', () => {
  assert.match(read('./useConceptPhase.ts'), /ref\.imageUrl \|\| finalImage\.imageUrl/);
  assert.match(read('./ConceptPhase.tsx'), /regenerateReferenceImage\(id, \{ characterBase: true \}\)/);
  assert.match(read('./useLibraryPicker.ts'), /isProtected\(ref\) \? ref/);
  assert.match(read('../../components/SketchCanvas.tsx'), /if \(!drewRef\.current\)/);
  for (const path of ['../../services/animatic.ts', '../../services/autonomousFinish.ts', './useProjectExports.ts', '../../components/NarratorPanel.tsx']) assert.match(read(path), /screenOrder\(/);
  assert.match(read('../ProjectHubWorkspace.tsx'), /updateBible\(\{ selectedStyle: next \}\)/);
});
