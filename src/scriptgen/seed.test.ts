import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { currentCartoonAvoid } from './cartoonDefaults.ts';
import { createRun } from './brief.ts';
import type { ImportBundle } from './importers.ts';
import { seedLibraryIfEmpty, SEED_LABEL } from './seed.ts';
import { createMemoryBackend, createScriptGenStore } from './store.ts';

const seed = JSON.parse(readFileSync(new URL('./seed/librarySeed.json', import.meta.url), 'utf8')) as ImportBundle;

test('the built-in Library holds niches, structures, styles and extras that point at each other', () => {
  assert.ok(seed.niches.length >= 20, `niches: ${seed.niches.length}`);
  assert.ok(seed.structures.length >= 15);
  assert.ok(seed.styles.length >= 100);
  assert.ok(seed.extras.length >= 1);
  const structureIds = new Set(seed.structures.map((structure) => structure.id));
  const missing = seed.niches.filter((niche) => niche.defaultStructureId && !structureIds.has(niche.defaultStructureId)).map((niche) => niche.name);
  assert.deepEqual(missing, []);
});

test('an empty Library is filled once, and a second open adds nothing', async () => {
  const store = createScriptGenStore(createMemoryBackend());
  assert.equal(await seedLibraryIfEmpty(store, async () => seed), true);
  assert.equal((await store.niches.list()).length, seed.niches.length);
  assert.equal((await store.structures.list()).length, seed.structures.length);
  const settings = await store.getSettings();
  assert.equal(settings.imports.length, 1);
  assert.equal(settings.imports[0].folder, SEED_LABEL);
  assert.equal(await seedLibraryIfEmpty(store, async () => seed), false);
  assert.equal((await store.getSettings()).imports.length, 1);
});

test('two pages opening together fill the Library once', async () => {
  const store = createScriptGenStore(createMemoryBackend());
  const results = await Promise.all([seedLibraryIfEmpty(store, async () => seed), seedLibraryIfEmpty(store, async () => seed)]);
  assert.deepEqual(results.sort(), [true, true]);
  assert.equal((await store.getSettings()).imports.length, 1);
});

test('a Library that was emptied by hand is not refilled, and one with items made by hand gets the built-in ones next to them', async () => {
  const store = createScriptGenStore(createMemoryBackend());
  await seedLibraryIfEmpty(store, async () => seed);
  for (const niche of await store.niches.list()) await store.niches.remove(niche.id);
  assert.equal(await seedLibraryIfEmpty(store, async () => seed), false);
  assert.equal((await store.niches.list()).length, 0);

  const other = createScriptGenStore(createMemoryBackend());
  await other.niches.put({ ...seed.niches[0], id: 'my-own-niche', name: 'My own niche', origin: 'manual', edited: true });
  assert.equal(await seedLibraryIfEmpty(other, async () => seed), true);
  assert.ok((await other.niches.list()).some((niche) => niche.id === 'my-own-niche' && niche.name === 'My own niche'));
  assert.ok((await other.structures.list()).length >= seed.structures.length);
  assert.equal(await seedLibraryIfEmpty(other, async () => seed), false);
});

test('older Cartoon libraries and saved run snapshots use the current defaults and retain custom rules', async () => {
  const cartoon = structuredClone(seed.niches.find(niche => niche.id === 'Cartoon')!);
  const retired = 'Scare or peril above the default level.';
  assert.ok(!cartoon.sections.stopAndAsk.includes(retired));
  cartoon.sections.stopAndAsk.push(retired, 'Ask before changing the ending.');
  const store = createScriptGenStore(createMemoryBackend());
  await store.niches.put(cartoon);
  const run = createRun('A clockwork mystery', 'Cartoon', 'step-by-step', { ...seed, niches: [cartoon], frameRules: seed.frameRules! });
  run.brief.mustAvoid = 'storms; frightening moments; fighting; anything unsafe for a child to copy; real brands';
  await store.runs.put(run);
  for (const niche of [(await store.niches.list())[0], (await store.runs.get(run.id))?.snapshots.niche]) {
    assert.ok(niche?.sections.stopAndAsk.includes('Ask before changing the ending.'));
    assert.ok(!niche?.sections.stopAndAsk.includes(retired));
  }
  assert.equal((await store.runs.list())[0].brief.mustAvoid, 'storms; real brands');
  assert.equal(currentCartoonAvoid('no fighting'), 'no fighting');
});

test('older genre defaults update without replacing custom rules or handmade niches', async () => {
  const store = createScriptGenStore(createMemoryBackend());
  for (const id of ['Action', 'Horror', 'Comedy']) {
    const niche = structuredClone(seed.niches.find(item => item.id === id)!);
    const old = id === 'Comedy' ? 'No joke that depends on cruelty to a child or animal.' : 'No harm to children or animals shown on screen.';
    assert.ok(!niche.sections.never.includes(old));
    niche.sections.never.push(old, 'Keep the ending ambiguous.');
    await store.niches.put(niche);
    const run = createRun('An episode', id, 'step-by-step', { ...seed, niches: [niche], frameRules: seed.frameRules! });
    await store.runs.put(run);
    for (const saved of [await store.niches.get(id), (await store.runs.get(run.id))?.snapshots.niche]) {
      assert.ok(saved?.sections.never.includes('Keep the ending ambiguous.'));
      assert.ok(!saved?.sections.never.includes(old));
    }
    await store.niches.put({ ...niche, origin: 'manual' });
    assert.deepEqual(await store.niches.get(id), { ...niche, origin: 'manual' });
  }
});
