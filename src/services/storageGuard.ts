// APP-570: a full browser storage must never take the editor down, and picture histories must not be what fills it.
// The Make Image page keeps a history list per project folder, with the pictures themselves inside, so a few projects could fill the
// whole store; then the next write of any setting threw, and one throw while the app started left a blank window.
// Pure apart from the storage passed in, so it runs under node's test runner.

export const PICTURE_HISTORY_PREFIX = 'image_generation_history_v1';
/** The most one project's picture history takes, in characters. The newest picture is always kept. */
export const HISTORY_LIST_BUDGET = 6_000_000;
/** The most all picture histories take together. */
export const HISTORY_TOTAL_BUDGET = 20_000_000;

type Store = { length: number; key: (index: number) => string | null; getItem: (key: string) => string | null; removeItem: (key: string) => void };

export const isPictureHistoryKey = (key: string): boolean => key === PICTURE_HISTORY_PREFIX || key.startsWith(`${PICTURE_HISTORY_PREFIX}:`);

export const isStorageFullError = (error: unknown): boolean => {
  const name = (error as { name?: string })?.name || '';
  const code = (error as { code?: number })?.code;
  return name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || code === 22 || code === 1014;
};

/** The newest entries of a history list (it is kept newest first) that fit the budget; at least the newest one. */
export const fitPictureHistory = <T>(entries: T[], budget: number = HISTORY_LIST_BUDGET): T[] => {
  const kept: T[] = [];
  let size = 2;
  for (const entry of entries) {
    size += JSON.stringify(entry).length + 1;
    if (kept.length > 0 && size > budget) break;
    kept.push(entry);
  }
  return kept;
};

const newestTime = (value: string): number => {
  // The first entry is the newest; reading its date without parsing megabytes of picture data.
  const match = /"createdAt":"([^"]+)"/.exec(value);
  const time = match ? Date.parse(match[1]) : NaN;
  return Number.isFinite(time) ? time : 0;
};

/** The histories of other projects, least recently used first. */
const otherHistories = (storage: Store, keep: string): Array<{ key: string; size: number; time: number }> => {
  const found: Array<{ key: string; size: number; time: number }> = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key || key === keep || !isPictureHistoryKey(key)) continue;
    const value = storage.getItem(key) || '';
    found.push({ key, size: value.length, time: newestTime(value) });
  }
  return found.sort((a, b) => a.time - b.time || b.size - a.size);
};

/** Removes the least recently used histories of other projects until all of them, with the list being saved, fit the budget. Returns how many went. */
export const enforceHistoryBudget = (storage: Store, currentKey: string, currentSize: number, total: number = HISTORY_TOTAL_BUDGET): number => {
  const others = otherHistories(storage, currentKey);
  let size = currentSize + others.reduce((sum, entry) => sum + entry.size, 0);
  let removed = 0;
  for (const entry of others) {
    if (size <= total) break;
    storage.removeItem(entry.key);
    size -= entry.size;
    removed += 1;
  }
  return removed;
};

export type StorageFull = { key: string; /** How many other projects' picture histories were removed to make room. */ removed: number; /** True when the value was saved after making room. */ saved: boolean };

type StorageProto = { setItem: (this: unknown, key: string, value: string) => void };

/**
 * Wraps setItem on the browser storage so that a full store never throws into the app. When a write does not fit, the picture histories
 * of other projects are removed, least recently used first, until it does; if it still does not, the write is dropped. Either way the
 * caller is told through `onFull`. Any other error, and any other storage, behaves as before.
 */
export const installStorageGuard = (proto: StorageProto, storage: Store, onFull: (info: StorageFull) => void = () => undefined): void => {
  const rawSet = proto.setItem;
  proto.setItem = function setItem(this: unknown, key: string, value: string) {
    try {
      rawSet.call(this, key, value);
      return;
    } catch (error) {
      if (this !== storage || !isStorageFullError(error)) throw error;
    }
    let removed = 0;
    let saved = false;
    const others = otherHistories(storage, key);
    // Nothing is thrown away for a write that would not fit even with all of it gone.
    const worthIt = others.reduce((sum, entry) => sum + entry.size, 0) >= value.length - (storage.getItem(key)?.length ?? 0);
    for (const entry of worthIt ? others : []) {
      storage.removeItem(entry.key);
      removed += 1;
      try { rawSet.call(this, key, value); saved = true; break; } catch (error) { if (!isStorageFullError(error)) throw error; }
    }
    console.warn(`[storage] full while saving "${key}": removed ${removed} picture histor${removed === 1 ? 'y' : 'ies'}, ${saved ? 'saved' : 'not saved'}`);
    try { onFull({ key, removed, saved }); } catch { /* telling the user must not fail the write either */ }
  };
};

/** What the user is told, once. */
export const describeStorageFull = (info: StorageFull): string => (info.saved
  ? `The editor's storage was full. The picture history of ${info.removed} other project${info.removed === 1 ? '' : 's'} on the Make Image page was removed to make room. Your projects and files are not affected.`
  : 'The editor\'s storage is full, so a setting could not be saved. Your projects and files are not affected.');
