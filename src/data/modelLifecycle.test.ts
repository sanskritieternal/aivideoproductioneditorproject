import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GEMINI_MODEL, MODEL_LIFECYCLE, assertModelRuns, currentModelId, isModelStopped, modelLifecycle, modelStopNote, offeredModels } from './modelLifecycle.ts';

const day = (iso: string) => new Date(`${iso}T12:00:00Z`);

test('a stopped model runs on its replacement, and the day before it still runs itself', () => {
  assert.equal(currentModelId('gemini-omni-1.1-flash', day('2026-12-09')), 'gemini-omni-1.1-flash');
  assert.equal(currentModelId('gemini-omni-1.1-flash', day('2026-12-10')), GEMINI_MODEL.video);
  assert.equal(currentModelId('a-model-nobody-knows', day('2030-01-01')), 'a-model-nobody-knows');
});

test('every replacement is a model of the table that has no stop date behind it', () => {
  for (const entry of MODEL_LIFECYCLE.filter((item) => item.replacement)) {
    const end = currentModelId(entry.id, day('2027-06-01'));
    assert.ok(modelLifecycle(end), `${entry.id} leads to ${end}, which is not in the table`);
    assert.equal(isModelStopped(end, day('2027-06-01')), false, `${entry.id} leads to ${end}, which stops too`);
  }
  for (const id of Object.values(GEMINI_MODEL)) assert.equal(isModelStopped(id, day('2027-06-01')), false, id);
});

test('the note comes 30 days before the end, names the date and the model to use, and changes on the day', () => {
  assert.equal(modelStopNote('aurora-fal', day('2026-11-30')), null);
  assert.equal(modelStopNote('aurora-fal', day('2026-12-23')), 'Creatify Aurora stops working on 3 January 2027. Use MiniMax H3 Max Lip Sync instead.');
  assert.equal(modelStopNote('aurora-fal', day('2027-01-03')), 'Creatify Aurora is no longer offered by its provider. Use MiniMax H3 Max Lip Sync instead.');
  assert.equal(modelStopNote(GEMINI_MODEL.video, day('2027-01-03')), null);
});

test('a stopped model that cannot be swapped is refused before anything is sent', () => {
  assert.doesNotThrow(() => assertModelRuns('fal-ai/creatify/aurora', day('2027-01-02')));
  assert.throws(() => assertModelRuns('fal-ai/creatify/aurora', day('2027-01-03')), /Nothing was sent, so nothing was charged/);
});

test('the Wan 2.1 and 2.2 endpoints of fal stop on 4 January 2027; Wan 2.7 and 3.0 stay', () => {
  const after = day('2027-01-04');
  for (const id of ['fal-ai/wan-i2v', 'fal-ai/wan/v2.2-a14b/image-to-video', 'fal-ai/wan-22-vace-fun-a14b/pose']) assert.equal(isModelStopped(id, after), true, id);
  for (const id of ['fal-ai/wan/v2.7/image-to-video', 'fal-ai/wan-27', 'wan/v3.0/text-to-video']) assert.equal(isModelStopped(id, after), false, id);
});

test('a model list leaves stopped models out, except the one a saved project has selected', () => {
  const list = [{ id: 'aurora-fal' }, { id: 'h3-lipsync-fal' }];
  assert.deepEqual(offeredModels(list, undefined, day('2027-02-01')).map((item) => item.id), ['h3-lipsync-fal']);
  assert.deepEqual(offeredModels(list, 'aurora-fal', day('2027-02-01')).length, 2);
});

test('the code names no Gemini model that has stopped or that the table does not know', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const files = ['src', 'electron', 'server'].flatMap((folder) => readdirSync(root + folder, { recursive: true, encoding: 'utf8' }).map((name) => `${folder}/${name.replace(/\\/g, '/')}`))
    .filter((name) => /\.(ts|tsx|js)$/.test(name) && !/\.test\.|node_modules|data\/modelLifecycle\.ts$/.test(name));
  assert.ok(files.length > 500, `only ${files.length} files were read`);
  // Ids of the app itself (Replicate routes, old names kept in a table that maps them), not names sent to Google.
  const ownIds = new Set(['gemini-3-pro', 'gemini-3-flash', 'gemini-3-pro-replicate', 'gemini-3-pro-image-replicate', 'gemini-3.1-pro', 'gemini-omni-flash', 'gemini-nano-banana-21', 'imagen-4']);
  const oldNameTables = new Set(['src/workspaces/AnalysisWorkspace.tsx', 'src/components/AutoCutPanel.tsx']);
  const wrong: string[] = [];
  for (const file of files) {
    for (const [, id] of readFileSync(root + file, 'utf8').matchAll(/['"`]((?:gemini|imagen)-(?:\d|omni-|live-|nano-|embedding-)[a-z0-9.-]*)['"`]/g)) {
      if (ownIds.has(id) || oldNameTables.has(file)) continue;
      if (!modelLifecycle(id)) wrong.push(`${file}: ${id} is not in modelLifecycle.ts`);
      else if (isModelStopped(id)) wrong.push(`${file}: ${id} has stopped; use ${currentModelId(id)}`);
    }
  }
  assert.deepEqual(wrong, []);
});
