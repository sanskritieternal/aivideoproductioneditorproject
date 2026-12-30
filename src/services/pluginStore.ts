// The list of installed plugins stays in browser storage; the LUT tables, millions of characters each, do not
// (audit F-0048). They go to the browser database and are read back into memory when the app starts.

export type StoredLut<T> = { id: string; name: string; lut?: T };
export type StoredPlugin<T> = { id: string; luts: Array<StoredLut<T>> };
export type LutBackend<T> = {
  getAll: () => Promise<Array<{ id: string; lut: T }>>;
  put: (id: string, lut: T) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
};
type KeyValue = { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void };

export const NOT_SAVED = 'The plugin could not be saved: the editor storage is full or blocked. Nothing was installed.';

export const createPluginStore = <T, P extends StoredPlugin<T>>(key: string, storage: () => KeyValue | null, backend: LutBackend<T> | null, changed: () => void) => {
  const tables = new Map<string, T>();

  const read = (): P[] => {
    try {
      const parsed = JSON.parse(storage()?.getItem(key) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry.id === 'string') : [];
    } catch { return []; }
  };

  /** The plugins with each table that is known. */
  const load = (): P[] => read().map((plugin) => ({ ...plugin, luts: (plugin.luts ?? []).map((entry) => (entry.lut ? entry : { ...entry, lut: tables.get(entry.id) })) }));

  /** Writes the list, without the tables that are safe in the database. Throws when the browser did not keep it. */
  const write = (plugins: P[]) => {
    const target = storage();
    if (!target) return;
    const text = JSON.stringify(plugins.map((plugin) => ({ ...plugin, luts: (plugin.luts ?? []).map((entry) => (tables.has(entry.id) ? { id: entry.id, name: entry.name } : entry)) })));
    target.setItem(key, text);
    if (target.getItem(key) !== text) throw new Error(NOT_SAVED);
    changed();
  };

  const save = async (plugins: P[]) => {
    if (backend) {
      for (const plugin of plugins) {
        for (const entry of plugin.luts ?? []) {
          if (!entry.lut || tables.get(entry.id) === entry.lut) continue;
          await backend.put(entry.id, entry.lut);
          tables.set(entry.id, entry.lut);
        }
      }
    }
    write(plugins);
  };

  const forget = async (ids: string[]) => {
    for (const id of ids) {
      tables.delete(id);
      await backend?.remove(id).catch(() => undefined);
    }
  };

  /** Reads the tables, then moves any still inside the list into the database. */
  const hydrate = async () => {
    if (!backend) return;
    for (const row of await backend.getAll()) tables.set(row.id, row.lut);
    const plugins = read();
    if (plugins.some((plugin) => plugin.luts?.some((entry) => entry.lut))) await save(plugins);
    else changed();
  };

  return { load, read, write, save, forget, hydrate };
};
