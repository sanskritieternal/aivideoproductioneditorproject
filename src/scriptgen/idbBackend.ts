// The browser database behind the Script Generator's store (the app's window has one; the tests use a Map).
import { createReopeningDatabase } from '../services/idbReopen.ts';
import type { Collection, StoreBackend } from './store.ts';

const DATABASE = 'ai-video-script-generator';
// Version 1 held the Library; version 2 adds the runs; version 3 adds the music styles. An upgrade only adds missing stores, so nothing kept is touched.
const VERSION = 3;
const STORES: Collection[] = ['niches', 'structures', 'styles', 'extras', 'music', 'runs', 'settings'];

const asRequest = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('The browser database refused the request.'));
});

export const createIdbBackend = (factory: IDBFactory = indexedDB, name: string = DATABASE, onCreated: () => void = () => {}): StoreBackend => {
  const transact = createReopeningDatabase(() => new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open(name, VERSION);
    request.onupgradeneeded = (event) => {
      if (event?.oldVersion === 0) onCreated();
      const db = request.result;
      for (const store of STORES) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('The browser would not open the Script Generator memory.'));
    request.onblocked = () => reject(new Error('The Script Generator memory is in use by another window.'));
  }));

  const run = <T>(collection: Collection, mode: IDBTransactionMode, work: (store: IDBObjectStore) => Promise<T>): Promise<T> => transact(collection, mode, async (transaction) => {
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('The browser database refused the change.'));
      transaction.onabort = () => reject(transaction.error || new Error('The browser database stopped the change (it may be full).'));
    });
    done.catch(() => undefined);
    const result = await work(transaction.objectStore(collection));
    await done;
    return result;
  });

  return {
    getAll: (collection) => run(collection, 'readonly', async (store) => {
      const keys = await asRequest(store.getAllKeys());
      const values = await asRequest(store.getAll());
      return keys.map((key, index) => ({ key: String(key), value: values[index] }));
    }),
    put: (collection, key, value) => run(collection, 'readwrite', async (store) => { await asRequest(store.put(value, key)); }),
    remove: (collection, key) => run(collection, 'readwrite', async (store) => { await asRequest(store.delete(key)); }),
  };
};
