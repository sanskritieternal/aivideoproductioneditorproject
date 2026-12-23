import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createMemoryBackend, createScriptGenStore, type Collection } from '../scriptgen/store.ts';
import { copiedKeyedBackend, copiedListBackend, type CopyEvents, type DiskCopy } from './diskCopy.ts';

const files = createRequire(import.meta.url)('../../electron/store-copy.js');

// The real files module in a temporary folder, so a test sees what the app would have on disk.
const disk = (): DiskCopy & { root: string } => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'store-copy-'));
  return {
    root,
    write: async (d, c, k, v) => files.writeRecord(root, d, c, k, v),
    remove: async (d, c, k) => files.removeRecord(root, d, c, k),
    read: async (d) => files.readDatabase(root, d),
    restoring: async (d) => files.isRestoring(root, d),
    setRestoring: async (d, on) => files.setRestoring(root, d, on),
  };
};
const log = () => {
  const restored: Array<Record<string, number>> = [];
  const failed: string[] = [];
  const events: CopyEvents = { restored: (_d, counts) => restored.push(counts), failed: (_d, error) => failed.push((error as Error).message) };
  return { restored, failed, events };
};
const COLLECTIONS: Collection[] = ['niches', 'structures', 'styles', 'extras', 'music', 'runs', 'settings'];
const open = (backend: ReturnType<typeof createMemoryBackend>, copy: DiskCopy, events: CopyEvents) => {
  const copied = copiedKeyedBackend(backend, 'script-generator', COLLECTIONS, copy, events);
  return { store: createScriptGenStore(copied.backend), created: copied.created };
};
const item = (id: string) => ({ id, name: id }) as never;

test('a database that was lost comes back from the files, once, and says what came back', async () => {
  const copy = disk();
  const first = open(createMemoryBackend(), copy, log().events);
  await first.store.runs.put(item('run-1'));
  await first.store.niches.put(item('village'));

  const seen = log();
  const second = open(createMemoryBackend(), copy, seen.events);
  assert.deepEqual((await second.store.runs.list()).map((run) => run.id), ['run-1']);
  assert.deepEqual((await second.store.niches.list()).map((niche) => niche.id), ['village']);
  assert.deepEqual(seen.restored, [{ niches: 1, runs: 1 }]);
});

test('a first write into an empty database restores before it saves, so nothing is buried', async () => {
  const copy = disk();
  await open(createMemoryBackend(), copy, log().events).store.runs.put(item('run-1'));
  const second = open(createMemoryBackend(), copy, log().events);
  await second.store.runs.put(item('run-2'));
  assert.deepEqual((await second.store.runs.list()).map((run) => run.id), ['run-1', 'run-2']);
});

test('what the user removed stays removed', async () => {
  const copy = disk();
  const first = open(createMemoryBackend(), copy, log().events);
  await first.store.runs.put(item('run-1'));
  await first.store.runs.put(item('run-2'));
  await first.store.runs.remove('run-1');
  const second = open(createMemoryBackend(), copy, log().events);
  assert.deepEqual((await second.store.runs.list()).map((run) => run.id), ['run-2']);
});

test('what was kept before there was a copy is copied at the first use', async () => {
  const copy = disk();
  const backend = createMemoryBackend();
  await backend.put('runs', 'old', { id: 'old', name: 'old' });
  const seen = log();
  await open(backend, copy, seen.events).store.runs.list();
  assert.equal(files.readDatabase(copy.root, 'script-generator').runs.length, 1);
  assert.deepEqual(seen.restored, []);
});

test('a restore cut short by a full drive is finished the next time', async () => {
  const copy = disk();
  const first = open(createMemoryBackend(), copy, log().events);
  await first.store.runs.put(item('run-1'));
  await first.store.runs.put(item('run-2'));

  const backend = createMemoryBackend();
  let puts = 0;
  const full = { ...backend, put: async (c: Collection, k: string, v: unknown) => { if ((puts += 1) > 1) throw new Error('full'); await backend.put(c, k, v); } };
  await assert.rejects(open(full, copy, log().events).store.runs.list(), /full/);
  assert.equal(files.isRestoring(copy.root, 'script-generator'), true);

  const again = open(backend, copy, log().events);
  assert.equal((await again.store.runs.list()).length, 2);
  assert.equal(files.isRestoring(copy.root, 'script-generator'), false);
});

test('a database made anew while the app runs is restored at the next use', async () => {
  const copy = disk();
  const backend = createMemoryBackend();
  const app = open(backend, copy, log().events);
  await app.store.runs.put(item('run-1'));
  await backend.remove('runs', 'run-1'); // the browser threw the database away
  await backend.put('niches', 'seeded', { id: 'seeded', name: 'seeded' });
  app.created();
  assert.equal((await app.store.runs.list()).length, 1);
});

test('a copy that cannot be written does not stop the save', async () => {
  const seen = log();
  const broken: DiskCopy = { ...disk(), write: async () => { throw new Error('no space'); } };
  const app = open(createMemoryBackend(), broken, seen.events);
  await app.store.runs.put(item('run-1'));
  assert.equal((await app.store.runs.list()).length, 1);
  assert.ok(seen.failed.includes('no space'));
});

test('a list database (series, films, ads) comes back too', async () => {
  const copy = disk();
  const list = () => {
    const data = new Map<string, unknown>();
    return { getAll: async () => [...data.values()], put: async (id: string, v: unknown) => { data.set(id, v); }, remove: async (id: string) => { data.delete(id); } };
  };
  await copiedListBackend(list(), 'series', copy, log().events).backend.put('s1', { id: 's1', title: 'One' });
  assert.deepEqual(await copiedListBackend(list(), 'series', copy, log().events).backend.getAll(), [{ id: 's1', title: 'One' }]);
});

test('a broken file is left out, and names cannot leave the folder', () => {
  const copy = disk();
  files.writeRecord(copy.root, 'series', 'items', '../../outside', { id: 'x' });
  fs.writeFileSync(path.join(copy.root, 'series', 'items', 'bad.json'), '{', 'utf8');
  assert.deepEqual(files.readDatabase(copy.root, 'series').items.map((record: { key: string }) => record.key), ['../../outside']);
  assert.equal(fs.readdirSync(path.join(copy.root, 'series', 'items')).length, 2);
  assert.throws(() => files.writeRecord(copy.root, '..', 'items', 'k', 1), /not a name/);
});
