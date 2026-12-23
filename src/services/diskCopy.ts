// APP-1043: what the app keeps in a browser database is also kept as files, and put back when the database comes up empty or new.
// Plain functions with the disk passed in, so they run under node's test runner. The app's wiring is in diskCopyApp.ts.

export type CopyRecord = { key: string; value: unknown };

export type DiskCopy = {
  write: (database: string, collection: string, key: string, value: unknown) => Promise<void>;
  remove: (database: string, collection: string, key: string) => Promise<void>;
  read: (database: string) => Promise<Record<string, CopyRecord[]>>;
  restoring: (database: string) => Promise<boolean>;
  setRestoring: (database: string, on: boolean) => Promise<void>;
};

export type CopyEvents = {
  /** Records were put back from the files; `counts` says how many in each collection. */
  restored: (database: string, counts: Record<string, number>) => void;
  /** A file could not be written or removed. The user's own save worked; only the copy is behind. */
  failed: (database: string, error: unknown) => void;
};

type Source = {
  database: string;
  collections: string[];
  getAll: (collection: string) => Promise<CopyRecord[]>;
  put: (collection: string, key: string, value: unknown) => Promise<void>;
};

export const createCopier = (source: Source, copy: DiskCopy, events: CopyEvents) => {
  const { database, collections } = source;
  let pending: Promise<void> | null = null;
  let fresh = false;
  const safely = async (work: () => Promise<void>) => {
    try { await work(); } catch (error) { events.failed(database, error); }
  };

  const prepare = async () => {
    const current = new Map<string, CopyRecord[]>();
    for (const collection of collections) current.set(collection, await source.getAll(collection));
    const empty = [...current.values()].every((records) => !records.length);
    const unfinished = await copy.restoring(database);
    if (empty || fresh || unfinished) {
      const disk = await copy.read(database);
      const missing = collections.flatMap((collection) => {
        const have = new Set(current.get(collection)!.map((record) => record.key));
        return (disk[collection] ?? []).filter((record) => !have.has(record.key)).map((record) => ({ collection, ...record }));
      });
      if (missing.length) {
        await copy.setRestoring(database, true);
        const counts: Record<string, number> = {};
        for (const record of missing) {
          await source.put(record.collection, record.key, record.value);
          counts[record.collection] = (counts[record.collection] ?? 0) + 1;
        }
        events.restored(database, counts);
      }
      if (missing.length || unfinished) await copy.setRestoring(database, false);
      fresh = false;
    }
    // Anything kept before there was a copy, or missed by a failed write. Files are never removed here.
    await safely(async () => {
      for (const [collection, records] of current) for (const record of records) await copy.write(database, collection, record.key, record.value);
    });
  };

  return {
    /** Call before every read and write: it restores first, so nothing new is saved over an empty database. */
    ready: (): Promise<void> => {
      if (!pending) {
        const run = prepare();
        pending = run;
        run.catch(() => { if (pending === run) pending = null; });
      }
      return pending;
    },
    wrote: (collection: string, key: string, value: unknown) => safely(() => copy.write(database, collection, key, value)),
    removed: (collection: string, key: string) => safely(() => copy.remove(database, collection, key)),
    /** The browser has just made the database anew: check the files again at the next call. */
    created: () => { fresh = true; pending = null; },
  };
};

export type Copier = ReturnType<typeof createCopier>;

type KeyedBackend<C extends string> = {
  getAll: (collection: C) => Promise<CopyRecord[]>;
  put: (collection: C, key: string, value: unknown) => Promise<void>;
  remove: (collection: C, key: string) => Promise<void>;
};

/** A database with named collections (the Script Generator's). */
export const copiedKeyedBackend = <C extends string>(backend: KeyedBackend<C>, database: string, collections: C[], copy: DiskCopy, events: CopyEvents) => {
  const copier = createCopier({
    database,
    collections,
    getAll: (collection) => backend.getAll(collection as C),
    put: (collection, key, value) => backend.put(collection as C, key, value),
  }, copy, events);
  const copied: KeyedBackend<C> = {
    getAll: async (collection) => { await copier.ready(); return backend.getAll(collection); },
    put: async (collection, key, value) => { await copier.ready(); await backend.put(collection, key, value); await copier.wrote(collection, key, value); },
    remove: async (collection, key) => { await copier.ready(); await backend.remove(collection, key); await copier.removed(collection, key); },
  };
  return { backend: copied, created: copier.created };
};

type ListBackend = {
  getAll: () => Promise<unknown[]>;
  put: (id: string, value: unknown) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

const ITEMS = 'items';

/** A database of one list whose items carry their own `id` (series, motion films, ad sets, presenters). */
export const copiedListBackend = (backend: ListBackend, database: string, copy: DiskCopy, events: CopyEvents) => {
  const copier = createCopier({
    database,
    collections: [ITEMS],
    getAll: async () => (await backend.getAll()).map((value) => ({ key: String((value as { id?: unknown } | null)?.id ?? ''), value })).filter((record) => record.key),
    put: (_collection, key, value) => backend.put(key, value),
  }, copy, events);
  const copied: ListBackend = {
    getAll: async () => { await copier.ready(); return backend.getAll(); },
    put: async (id, value) => { await copier.ready(); await backend.put(id, value); await copier.wrote(ITEMS, id, value); },
    remove: async (id) => { await copier.ready(); await backend.remove(id); await copier.removed(ITEMS, id); },
  };
  return { backend: copied, created: copier.created };
};
