// Audit WP-39 (F-0434): a model the fact tables give sound to is not treated as silent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { modelSpeaksFromPrompt } from './videoNarrationPrompt.ts';
import { VIDEO_MODEL_FACTS } from '../data/videoModelFacts.ts';
import { MACHGEN_VIDEO_MODELS } from './machgenModels.ts';

// Read from the source: the catalog module imports the whole Project hub.
const catalog = readFileSync(new URL('../workspaces/project-hub/modelCatalogs.ts', import.meta.url), 'utf8');
const hubIds = [...catalog.slice(catalog.indexOf('MACHGEN_HUB_VIDEO_IDS:')).split('};')[0].matchAll(/'(machgen-[\w-]+)': '([^']+)'/g)];

const on = { klingAudio: true, ltxAudio: true };

test('every model in the fact table speaks or not as the table says', () => {
  for (const [id, fact] of Object.entries(VIDEO_MODEL_FACTS)) {
    if (fact.audio === true) assert.equal(modelSpeaksFromPrompt(id, on), true, `${id} has sound`);
    if (fact.audio === false) assert.equal(modelSpeaksFromPrompt(id, on), false, `${id} has no sound`);
  }
});

test('every MachGen model speaks or not as its table says', () => {
  assert.ok(hubIds.length >= 5);
  for (const [, hubId, model] of hubIds) {
    assert.equal(modelSpeaksFromPrompt(hubId), MACHGEN_VIDEO_MODELS[model as keyof typeof MACHGEN_VIDEO_MODELS].audio, hubId);
  }
});

test('the models the audit named have a voice', () => {
  for (const id of ['kling-26', 'ltx', 'ltx-23-fast', 'flux-3-t2v-fal', 'flux-3-i2v-fal', 'happy-horse-t2v-fal', 'happy-horse-i2v-fal', 'minimax-h3-reference-fal', 'machgen-minimax-h3']) {
    assert.equal(modelSpeaksFromPrompt(id), true, id);
  }
  assert.equal(modelSpeaksFromPrompt('ltx-23-pro', { ltxAudio: false }), false, 'the sound switch still counts');
});
