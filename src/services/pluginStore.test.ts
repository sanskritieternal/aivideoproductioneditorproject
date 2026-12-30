import test from 'node:test';
import assert from 'node:assert/strict';
import { createPluginStore, NOT_SAVED, type LutBackend } from './pluginStore.ts';
import { installStorageGuard } from './storageGuard.ts';

type Lut = string;
const memory = () => {
  const rows = new Map<string, Lut>();
  const backend: LutBackend<Lut> = { getAll: async () => [...rows].map(([id, lut]) => ({ id, lut })), put: async (id, lut) => { rows.set(id, lut); }, remove: async (id) => { rows.delete(id); } };
  return { rows, backend };
};
const box = (limit = Infinity) => {
  const map = new Map<string, string>();
  return {
    map,
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    removeItem: (k: string) => { map.delete(k); },
    setItem(k: string, v: string) {
      const used = [...map].reduce((sum, [key, value]) => sum + (key === k ? 0 : value.length), 0);
      if (used + v.length > limit) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
      map.set(k, v);
    },
  };
};
const plugin = (lut: string) => ({ id: 'p', luts: [{ id: 'l1', name: 'Warm', lut }] });

test('the tables go to the database, an old list is moved there, and both read back', async () => {
  const storage = box();
  storage.setItem('plugins', JSON.stringify([plugin('TABLE')]));
  const { rows, backend } = memory();
  await createPluginStore('plugins', () => storage, backend, () => undefined).hydrate();
  assert.equal(rows.get('l1'), 'TABLE');
  assert.equal(storage.getItem('plugins'), JSON.stringify([{ id: 'p', luts: [{ id: 'l1', name: 'Warm' }] }]));
  const again = createPluginStore('plugins', () => storage, backend, () => undefined);
  await again.hydrate();
  assert.equal(again.load()[0].luts[0].lut, 'TABLE');
});

test('a list that cannot be saved is reported, and no picture history is deleted for it', async () => {
  const storage = box(500);
  storage.setItem('image_generation_history_v1:other', 'h'.repeat(100));
  const proto = { setItem: storage.setItem };
  const guarded = Object.assign(storage, proto);
  installStorageGuard(guarded as never, guarded as never);
  const store = createPluginStore('plugins', () => guarded, null, () => undefined);
  await assert.rejects(store.save([plugin('x'.repeat(2000))]), { message: NOT_SAVED });
  assert.equal(storage.getItem('image_generation_history_v1:other')?.length, 100);
});
