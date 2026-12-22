import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { GEMINI_MODEL } from '../data/modelLifecycle.ts';
import { VEO_API_MODEL, isVeoModel, isVeoPageModel } from './veoModelNames.ts';

test('the Veo ids of the pages and the hub map to the model names the Gemini and Replicate calls take', () => {
  assert.deepEqual({ ...VEO_API_MODEL }, {
    'gemini-omni': 'gemini-omni-1.2-flash',
    'veo-fast': 'veo-3.1-fast-generate-preview',
    veo: 'veo-3.1-generate-preview',
  });
  for (const id of Object.keys(VEO_API_MODEL)) assert.ok(isVeoPageModel(id), id);
  assert.equal(isVeoPageModel('veo-3.1-generate-preview'), false, 'an API name is not an id');
  assert.equal(isVeoPageModel('constructor'), false);
});

test('only the two Veo 3.1 models take Veo element hints, not Gemini Omni', () => {
  assert.equal(isVeoModel('veo'), true);
  assert.equal(isVeoModel('veo-fast'), true);
  assert.equal(isVeoModel('gemini-omni'), false);
});

test('Make Video passes the same API names that the table holds', () => {
  const page = readFileSync(new URL('../workspaces/VideoGenerationWorkspace.tsx', import.meta.url), 'utf8');
  for (const name of Object.values(VEO_API_MODEL)) assert.ok(page.includes(`'${name}'`) || (name === GEMINI_MODEL.video && page.includes('GEMINI_MODEL.video')), `Make Video does not use ${name}`);
});
