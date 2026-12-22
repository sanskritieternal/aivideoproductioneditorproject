import assert from 'node:assert/strict';
import test from 'node:test';
import { BACKUP_SUFFIX, backupText, makeBackup, parseBackup, restoreBackup, restoreSummary, secondsText, testModel } from './backup.ts';
import { createRun } from './brief.ts';
import { duplicateRun } from './runList.ts';
import { createMemoryBackend, createScriptGenStore } from './store.ts';
import { EMPTY_SETTINGS, type Niche } from './types.ts';

const library = { niches: [], structures: [], styles: [], frameRules: EMPTY_SETTINGS().frameRules };
const niche = (id: string, name: string, over: Partial<Niche> = {}): Niche => ({
  id, name, origin: 'import', edited: false, createdAt: '2026-11-27T00:00:00.000Z', updatedAt: '2026-11-27T00:00:00.000Z', defaultStructureId: '',
  sections: { useWhen: [], must: ['a'], never: [], research: [], bible: [], scriptAndShots: [], disclaimers: [], stopAndAsk: [], checklist: [] }, ...over,
});

const filled = async () => {
  const store = createScriptGenStore(createMemoryBackend());
  await store.niches.put(niche('Kids', 'Kids'));
  await store.runs.put(createRun('Why kites fly', 'Kids', 'step-by-step', library, new Date('2026-12-02T10:00:00Z')));
  await store.saveSettings({ ...EMPTY_SETTINGS(), backupBeforeRedo: false });
  return store;
};

test('export everything then restore into an empty store gives the same Library', async () => {
  const source = await filled();
  const text = backupText(await makeBackup(source, new Date('2026-12-02T12:00:00Z')));
  const target = createScriptGenStore(createMemoryBackend());
  const result = await restoreBackup(target, parseBackup(text));
  assert.equal(result.restored.niches, 1);
  assert.equal(result.restored.runs, 1);
  assert.deepEqual(await target.niches.list(), await source.niches.list());
  assert.deepEqual(await target.runs.list(), await source.runs.list());
  assert.match(restoreSummary(result), /Restored 2 item/);
});

test('restore never overwrites an item edited in the app, unless asked', async () => {
  const source = await filled();
  const backup = await makeBackup(source);
  const target = createScriptGenStore(createMemoryBackend());
  await target.niches.put(niche('Kids', 'Kids', { edited: true, origin: 'user', sections: { ...niche('x', 'x').sections, must: ['my own rule'] } }));
  const kept = await restoreBackup(target, backup);
  assert.deepEqual(kept.kept, ['Kids']);
  assert.deepEqual((await target.niches.get('Kids'))!.sections.must, ['my own rule']);
  const forced = await restoreBackup(target, backup, { overwrite: true });
  assert.equal(forced.restored.niches, 1);
  assert.deepEqual((await target.niches.get('Kids'))!.sections.must, ['a']);
});

test('a run in the app that differs from the backup is left alone', async () => {
  const source = await filled();
  const backup = await makeBackup(source);
  const target = createScriptGenStore(createMemoryBackend());
  const changed = { ...backup.runs[0], topic: 'changed here' };
  await target.runs.put(changed);
  const result = await restoreBackup(target, backup);
  assert.equal(result.restored.runs, 0);
  assert.equal(result.kept.length, 1);
  assert.equal((await target.runs.get(changed.id))!.topic, 'changed here');
});

test('an untouched imported item is replaced, an identical one is not counted', async () => {
  const source = await filled();
  const backup = await makeBackup(source);
  const target = createScriptGenStore(createMemoryBackend());
  await target.niches.put(niche('Kids', 'Kids', { sections: { ...niche('x', 'x').sections, must: ['old'] } }));
  assert.equal((await restoreBackup(target, backup)).restored.niches, 1);
  assert.equal((await restoreBackup(target, backup)).restored.niches, 0);
});

test('a file that is not a backup is refused in plain words', () => {
  assert.throws(() => parseBackup('not json'), /not readable JSON/);
  assert.throws(() => parseBackup('{"kind":"other"}'), /not a Script Generator backup/);
  assert.throws(() => parseBackup('null'), /not a Script Generator backup/);
  const empty = parseBackup('{"kind":"script-generator-backup","niches":[{"nope":1}]}');
  assert.equal(empty.niches.length, 0);
});

test('the setting defaults to on and a saved store without it still reads as on', async () => {
  assert.equal(EMPTY_SETTINGS().backupBeforeRedo, true);
  const backend = createMemoryBackend();
  await backend.put('settings', 'settings', { frameRules: EMPTY_SETTINGS().frameRules, variations: [], imports: [] });
  assert.equal((await createScriptGenStore(backend).getSettings()).backupBeforeRedo, true);
});

test('the run backup is a copy named "X backup", not imported, with its own id', () => {
  const run = { ...createRun('Why kites fly', 'Kids', 'step-by-step', library, new Date('2026-12-02T10:00:00Z')), approved: [1, 7] };
  const copy = duplicateRun(run, new Date('2026-12-02T11:00:00Z'), BACKUP_SUFFIX);
  assert.equal(copy.name, `${run.name} backup`);
  assert.notEqual(copy.id, run.id);
  assert.deepEqual(copy.approved, [1]);
  const long = duplicateRun({ ...run, name: 'x'.repeat(80) }, new Date(), BACKUP_SUFFIX);
  assert.equal(long.name.length, 70);
  assert.ok(long.name.endsWith(' backup'));
});

test('the model test reports ok with the time, and failed with the reason, and never throws', async () => {
  let t = 1000;
  const clock = () => { t += 1500; return t; };
  const ok = await testModel(async () => '{"ok":true}', clock);
  assert.deepEqual([ok.ok, ok.ms], [true, 1500]);
  assert.equal(secondsText(ok.ms), '1.5 s');
  const notJson = await testModel(async () => 'hello', clock);
  assert.equal(notJson.ok, false);
  const failed = await testModel(async () => { throw new Error('quota used up'); }, clock);
  assert.deepEqual([failed.ok, failed.text], [false, 'quota used up']);
});

test('own topics, types and default setups come back; what is already there is kept', async () => {
  const from = createScriptGenStore(createMemoryBackend());
  const own = { id: 'own', niche: 'General_Knowledge', name: 'My type', topics: ['One', 'Two'], details: { Two: { hook: 'why' } } };
  await from.saveSettings({ ...(await from.getSettings()), topicTypes: [own], nicheSetups: { General_Knowledge: { tone: 'calm' }, History: { tone: 'grand' } } });
  const backup = parseBackup(backupText(await makeBackup(from)));
  const target = createScriptGenStore(createMemoryBackend());
  await target.saveSettings({ ...(await target.getSettings()), topicTypes: [{ ...own, topics: ['One', 'Three'], details: {} }], nicheSetups: { History: { tone: 'mine' } } });
  const result = await restoreBackup(target, backup);
  const settings = await target.getSettings();
  assert.deepEqual(settings.topicTypes?.[0].topics, ['One', 'Three', 'Two']);
  assert.deepEqual(settings.topicTypes?.[0].details?.Two, { hook: 'why' });
  assert.deepEqual(settings.nicheSetups, { History: { tone: 'mine' }, General_Knowledge: { tone: 'calm' } });
  assert.equal(result.restored.topics, 1);
});
