// The Script Generator's own memory: niches, structures, styles and extras, kept on this computer. Where the pieces are
// written is passed in (the app uses one browser database, the tests a Map), so all of this runs under node's test runner.

import type { ExtraDefinition, MusicStyle, Niche, Run, ScriptGenSettings, Stamped, Structure, VisualStyle } from './types.ts';
import { EMPTY_SETTINGS, slugify } from './types.ts';

import { currentCartoonNiche, currentCartoonRun } from './cartoonDefaults.ts';

export type Collection = 'niches' | 'structures' | 'styles' | 'extras' | 'music' | 'runs' | 'settings';

export type StoreBackend = {
  getAll: (collection: Collection) => Promise<Array<{ key: string; value: unknown }>>;
  put: (collection: Collection, key: string, value: unknown) => Promise<void>;
  remove: (collection: Collection, key: string) => Promise<void>;
};

export const createMemoryBackend = (): StoreBackend => {
  const data = new Map<Collection, Map<string, unknown>>();
  const of = (collection: Collection) => {
    let map = data.get(collection);
    if (!map) { map = new Map(); data.set(collection, map); }
    return map;
  };
  return {
    getAll: async (collection) => [...of(collection).entries()].map(([key, value]) => ({ key, value: structuredClone(value) })),
    put: async (collection, key, value) => { of(collection).set(key, structuredClone(value)); },
    remove: async (collection, key) => { of(collection).delete(key); },
  };
};

export type Repo<T extends Stamped> = {
  list: () => Promise<T[]>;
  get: (id: string) => Promise<T | null>;
  /** Saves an item as it is (used by the import). */
  put: (item: T) => Promise<void>;
  /** Saves an item the user changed: an imported item becomes `edited`, and the time is updated. */
  saveEdit: (item: T) => Promise<T>;
  remove: (id: string) => Promise<void>;
  /** A free id for a new item with this name. */
  freeId: (name: string) => Promise<string>;
};

const makeRepo = <T extends Stamped>(backend: StoreBackend, collection: Collection, now: () => string, read: (item: T) => T = item => item): Repo<T> => {
  const list = async () => (await backend.getAll(collection)).map((row) => read(row.value as T)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  return {
    list,
    get: async (id) => {
      const row = (await backend.getAll(collection)).find(entry => entry.key === id);
      return row ? read(row.value as T) : null;
    },
    put: async (item) => { await backend.put(collection, item.id, item); },
    saveEdit: async (item) => {
      const next = { ...item, edited: item.origin === 'import' ? true : item.edited, updatedAt: now() } as T;
      await backend.put(collection, next.id, next);
      return next;
    },
    remove: async (id) => { await backend.remove(collection, id); },
    freeId: async (name) => {
      const taken = new Set((await backend.getAll(collection)).map((row) => row.key.toLowerCase()));
      const base = slugify(name);
      if (!taken.has(base)) return base;
      for (let n = 2; ; n += 1) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
    },
  };
};

export type ScriptGenStore = {
  niches: Repo<Niche>;
  structures: Repo<Structure>;
  styles: Repo<VisualStyle>;
  extras: Repo<ExtraDefinition>;
  music: Repo<MusicStyle>;
  runs: Repo<Run>;
  getSettings: () => Promise<ScriptGenSettings>;
  saveSettings: (settings: ScriptGenSettings) => Promise<void>;
};

const SETTINGS_KEY = 'settings';

export const createScriptGenStore = (backend: StoreBackend, now: () => string = () => new Date().toISOString()): ScriptGenStore => ({
  niches: makeRepo<Niche>(backend, 'niches', now, currentCartoonNiche),
  structures: makeRepo<Structure>(backend, 'structures', now),
  styles: makeRepo<VisualStyle>(backend, 'styles', now),
  extras: makeRepo<ExtraDefinition>(backend, 'extras', now),
  music: makeRepo<MusicStyle>(backend, 'music', now),
  runs: makeRepo<Run>(backend, 'runs', now, currentCartoonRun),
  getSettings: async () => {
    const row = (await backend.getAll('settings')).find((entry) => entry.key === SETTINGS_KEY);
    return { ...EMPTY_SETTINGS(), ...((row?.value as Partial<ScriptGenSettings> | undefined) ?? {}) };
  },
  saveSettings: async (settings) => { await backend.put('settings', SETTINGS_KEY, settings); },
});
