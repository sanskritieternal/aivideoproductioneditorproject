// The browser database behind the series store. The app's window has one; the tests use a Map (createMemoryBackend).
import { createReopeningDatabase } from '../services/idbReopen.ts';
import type { SeriesBackend } from './store.ts';

const STORE = 'series';
const asRequest = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('The series could not be read or saved.'));
});

export const createIdbBackend = (factory: IDBFactory = indexedDB, name = 'ai-video-series', what = 'The series', onCreated: () => void = () => {}): SeriesBackend => {
  const transact = createReopeningDatabase(() => new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open(name, 1);
    request.onupgradeneeded = (event) => { if (event?.oldVersion === 0) onCreated(); if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error(`${what}: the store could not be opened.`));
    request.onblocked = () => reject(new Error(`${what}: the store is in use by another window.`));
  }));
  const run = <T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => Promise<T>): Promise<T> => transact(STORE, mode, async (transaction) => {
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error(`${what} could not be saved.`));
      transaction.onabort = () => reject(transaction.error || new Error(`${what} could not be saved. The disk may be full.`));
    });
    done.catch(() => undefined);
    const result = await work(transaction.objectStore(STORE));
    await done;
    return result;
  });
  return {
    getAll: () => run('readonly', (store) => asRequest(store.getAll())),
    put: (id, value) => run('readwrite', async (store) => { await asRequest(store.put(value, id)); }),
    remove: (id) => run('readwrite', async (store) => { await asRequest(store.delete(id)); }),
  };
};
