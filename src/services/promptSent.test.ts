import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { customPresetPrompt } from './presetService.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('an own style, shot type or light sends its words (audit F-0208)', () => {
  const store = new Map([['custom_lighting_presets', JSON.stringify([{ id: 'custom-1', prompt: 'two candles' }])]]);
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (key: string) => store.get(key) ?? null };
  assert.equal(customPresetPrompt('LIGHTING', 'custom-1'), 'two candles');
  assert.equal(customPresetPrompt('LIGHTING', 'golden'), '');
  assert.match(read('../workspaces/ImageGenerationWorkspace.tsx'), /customPresetPrompt\('SHOT_TYPE'/);
});

test('the storyboard preview and Generate build the words in one place (audit F-0451)', () => {
  const hook = read('../workspaces/project-hub/useShotImageGeneration.ts');
  assert.equal(hook.match(/prepareStoryboard\(shot, /g)?.length, 2);
  assert.match(read('../workspaces/project-hub/StoryboardPhase.tsx'), /final=\{\{ later: preview\.later \}\}/);
  assert.doesNotMatch(read('../workspaces/ProjectHubWorkspace.tsx'), /const previewStoryboardPrompt/);
});

test('a softer Midjourney prompt is sent only on a yes, and a reply too short to be a prompt is refused', async () => {
  const service = read('./midjourneyAgentService.ts');
  assert.match(service, /if \(options\.unattended\) throw error;/);
  assert.match(service, /if \(!send\) throw error;/);
  const { usablePrompt } = await import('./aiAnswer.ts');
  assert.throws(() => usablePrompt('ok.', 'motion prompt'), /no usable motion prompt/);
  assert.equal(usablePrompt('She turns slowly toward the door.', 'motion prompt'), 'She turns slowly toward the door.');
});
