// Audit WP-39 (F-0435, F-0211): Filming's Auto chooses the engine before the length, the pictures and the voice are worked out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const hook = read('./useShotVideoGeneration.ts');

test('the engine is chosen at the top of the shot, so everything below is worked out for it', () => {
  const body = hook.slice(hook.indexOf('const generateShotVideoOnce'));
  const chosen = body.indexOf('const videoModel = autoEngine;');
  assert.ok(chosen > 0);
  for (const later of ['resolveShotSeconds(videoModel, shot)', 'const takesCastPictures', 'const contextReferenceImages', 'filmingAudioFor(shot, Boolean(voiceoverPayload), videoModel)']) {
    assert.ok(body.indexOf(later) > chosen, later);
  }
  assert.doesNotMatch(body.slice(chosen), /videoModel === 'auto'/);
});

test('Auto keeps the wanted length and counts the cast pictures', () => {
  assert.match(hook, /case 'auto':\s+return \{ supported: true, options: \[4, 5, 6, 8, 10, 12, 15\]/);
  assert.match(hook, /referenceCount: castReferencesForShot\(references, shot\)\.length,/);
});

test('every Auto goes through the key check', () => {
  for (const path of ['./useShotVideoGeneration.ts', './useShotImageGeneration.ts', '../ProjectHubWorkspace.tsx', '../ImageGenerationWorkspace.tsx', '../VideoGenerationWorkspace.tsx']) {
    const source = read(path);
    for (const match of source.matchAll(/pick(?:Image|Video)Model\(\{/g)) {
      assert.match(source.slice(Math.max(0, match.index - 400), match.index), /pickWithKeys\(/, `${path} asks a picker without the key check`);
    }
  }
});
