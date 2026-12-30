import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { KIND_USE, buildKnowledgeCoverageMarkdown } from './coverageDoc.ts';
import { KNOWLEDGE_KINDS } from './registry.ts';
import { hubLogicFileNames, readHubSource } from '../workspaces/project-hub/hubSource.ts';

// A Windows checkout may hold CRLF line endings; the generated text uses LF.
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('the coverage document in docs/ matches the registry (run scripts/generate-knowledge-coverage.mjs to update it)', () => {
  assert.equal(read('docs/CINEMATIC_KNOWLEDGE_COVERAGE.md'), buildKnowledgeCoverageMarkdown());
});

test('every kind is described, and what the document says about the Director and the prompt is true of the code', () => {
  assert.deepEqual(Object.keys(KIND_USE).sort(), [...KNOWLEDGE_KINDS].sort());
  const director = read('src/utils/directorAgent.ts');
  const hub = readHubSource();
  const tools = read('src/services/projectAgentTools.ts');
  assert.match(director, /directorVocabulary\('shotType'\)/);
  assert.match(director, /directorVocabulary\('lighting'\)/);
  assert.match(director, /listKnowledge\('composition'\)/);
  assert.match(director, /listKnowledge\('weather'\)/);
  assert.match(hub, /shotKnowledgePrompt\(shot\)/, 'the storyboard prompt uses the registry words');
  assert.match(tools, /knowledgeConflicts\(/, 'the agent tools report conflicts');
  for (const kind of KNOWLEDGE_KINDS) if (KIND_USE[kind].promptFromRegistry) assert.ok(['movement', 'composition', 'weather', 'eyeline', 'screenSide', 'costume', 'prop', 'sound', 'cut', 'shotType', 'lighting', 'lens', 'camera'].includes(kind), `${kind}: only kinds whose phrase the registry holds may say so`);
});

test('no library file imports an image or other asset, so the registry runs in plain Node', () => {
  for (const file of ['src/data/compositionData.ts', 'src/data/weatherData.ts', 'src/data/shotPresetIds.ts', 'src/knowledge/registry.ts']) {
    assert.doesNotMatch(read(file), /from '[^']*\.(png|jpe?g|svg|webp|gif)'/i, file);
  }
});

test('the Project Hub paths that build a prompt read the camera, lens, shot-type and light words from one helper (L-18)', () => {
  const hub = readHubSource();
  // The storyboard preview and Generate are one path since audit F-0451 (prepareStoryboard), so filming is the second.
  assert.ok((hub.match(/shotLookWords\(shot/g) || []).length >= 2, 'storyboard (with its preview) and filming use shotLookWords');
  assert.match(hub, /const previewStoryboardText = [\s\S]{0,500}prepareStoryboard\(shot, /, 'the preview builds its words with the same helper as Generate');
  // Parts of the Project Hub live in project-hub/; a copy of the lookup there counts too.
  const parts = readdirSync(new URL('../workspaces/project-hub/', import.meta.url)).filter((file) => !hubLogicFileNames().includes(file)).map((file) => read(`src/workspaces/project-hub/${file}`));
  assert.equal(([hub, ...parts].join('\n').match(/SHOT_TYPE_PRESETS\.find\(/g) || []).length <= 2, true, 'no second copy of the shot-type lookup');
});
