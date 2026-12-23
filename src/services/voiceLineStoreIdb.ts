// The browser database behind voiceLineStore.ts and voiceAnswerStore.ts (the app's window has one; the tests use a Map). Two stores for each:
// a small index of what is kept (read at start, so the contents are never loaded just to count them) and the contents themselves.
import { createReopeningDatabase } from './idbReopen.ts';
import type { LineBackend, LineInfo, StoredLine } from './voiceLineStore';
import type { AnswerBackend, AnswerInfo, StoredAnswer } from './voiceAnswerStore';

const DATABASE = 'ai-video-voice-lines';
// Version 1 held the spoken lines; version 2 adds the kept answers of the transcription and translation services.
const VERSION = 2;
const INDEX = 'index';
const LINES = 'lines';
const ANSWER_INDEX = 'answers-index';
const ANSWERS = 'answers';

const asRequest = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error('The browser database refused the request.'));
});

export type IdbDatabase = {
  /** Runs the work in one transaction over the named stores and answers when the browser has committed it. */
  transact: <T>(stores: string[], mode: IDBTransactionMode, work: (open: (name: string) => IDBObjectStore) => Promise<T> | T) => Promise<T>;
};

export const createIdbDatabase = (factory: IDBFactory = indexedDB, name: string = DATABASE): IdbDatabase => {
  const transact = createReopeningDatabase(() => new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open(name, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of [INDEX, LINES, ANSWER_INDEX, ANSWERS]) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('The browser would not open its voice memory.'));
    request.onblocked = () => reject(new Error('The voice memory is in use by another window.'));
  }));

  return {
    transact: (stores, mode, work) => transact(stores, mode, async (transaction) => {
      const done = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error('The browser database refused the change.'));
        transaction.onabort = () => reject(transaction.error || new Error('The browser database stopped the change (it may be full).'));
      });
      done.catch(() => undefined);
      const result = await work((store) => transaction.objectStore(store));
      await done;
      return result;
    }),
  };
};

let shared: IdbDatabase | null = null;
/** The one database of this window, opened on first use, for the lines and the answers alike. */
export const appVoiceDatabase = (): IdbDatabase => (shared ||= createIdbDatabase());

export const createIdbLineBackend = (database: IdbDatabase = appVoiceDatabase()): LineBackend => ({
  list: () => database.transact([INDEX], 'readonly', (open) => asRequest(open(INDEX).getAll())).then((rows) => (rows as LineInfo[])),
  read: (key) => database.transact([LINES], 'readonly', async (open) => {
    const row = await asRequest(open(LINES).get(key));
    if (!row) return undefined;
    const bytes = row.bytes instanceof ArrayBuffer ? new Uint8Array(row.bytes) : row.bytes;
    return { ...row, bytes } as StoredLine;
  }),
  write: (line) => database.transact([INDEX, LINES], 'readwrite', (open) => {
    open(LINES).put(line);
    open(INDEX).put({ key: line.key, size: line.bytes.byteLength, savedAt: line.savedAt, usedAt: line.usedAt } satisfies LineInfo);
  }),
  touch: (key, usedAt) => database.transact([INDEX], 'readwrite', async (open) => {
    const row = await asRequest(open(INDEX).get(key));
    if (row) open(INDEX).put({ ...row, usedAt });
  }),
  remove: (keys) => database.transact([INDEX, LINES], 'readwrite', (open) => { for (const key of keys) { open(INDEX).delete(key); open(LINES).delete(key); } }),
  clear: () => database.transact([INDEX, LINES], 'readwrite', (open) => { open(INDEX).clear(); open(LINES).clear(); }),
});

export const createIdbAnswerBackend = (database: IdbDatabase = appVoiceDatabase()): AnswerBackend => ({
  list: () => database.transact([ANSWER_INDEX], 'readonly', (open) => asRequest(open(ANSWER_INDEX).getAll())).then((rows) => (rows as AnswerInfo[])),
  read: (key) => database.transact([ANSWERS], 'readonly', async (open) => (await asRequest(open(ANSWERS).get(key))) as StoredAnswer | undefined),
  write: (answer) => database.transact([ANSWER_INDEX, ANSWERS], 'readwrite', (open) => {
    open(ANSWERS).put(answer);
    open(ANSWER_INDEX).put({ key: answer.key, size: answer.value.length, savedAt: answer.savedAt, usedAt: answer.usedAt } satisfies AnswerInfo);
  }),
  touch: (key, usedAt) => database.transact([ANSWER_INDEX], 'readwrite', async (open) => {
    const row = await asRequest(open(ANSWER_INDEX).get(key));
    if (row) open(ANSWER_INDEX).put({ ...row, usedAt });
  }),
  remove: (keys) => database.transact([ANSWER_INDEX, ANSWERS], 'readwrite', (open) => { for (const key of keys) { open(ANSWER_INDEX).delete(key); open(ANSWERS).delete(key); } }),
  clear: () => database.transact([ANSWER_INDEX, ANSWERS], 'readwrite', (open) => { open(ANSWER_INDEX).clear(); open(ANSWERS).clear(); }),
});
