// What is typed and made on a page is kept outside the page, per project, so opening another page does not
// throw it away, and an answer that arrives late still lands (audit F-0034, F-0065, F-0072).
// Text also goes to this computer's app storage and survives a restart; pictures and sound stay in memory.

import { useCallback, useState, useSyncExternalStore } from 'react';

const STORAGE_PREFIX = 'pageDraft:v1:';
const MAX_SAVED_CHARS = 200_000;

type Cell = { value: unknown; listeners: Set<() => void> };
const cells = new Map<string, Cell>();

let project = 'default';
const projectListeners = new Set<() => void>();
export const draftProjectKey = (path?: string | null, name?: string | null): string => (path || name || 'default').trim().toLowerCase();
export const setDraftProject = (key: string): void => {
  if (key === project) return;
  project = key;
  projectListeners.forEach((listener) => listener());
};
const subscribeProject = (listener: () => void) => { projectListeners.add(listener); return () => { projectListeners.delete(listener); }; };
export const getDraftProject = (): string => project;

const storage = (): Storage | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};
const readSaved = (key: string): unknown => {
  try {
    const raw = storage()?.getItem(STORAGE_PREFIX + key);
    return raw == null ? undefined : JSON.parse(raw);
  } catch { return undefined; }
};
const writeSaved = (key: string, value: unknown) => {
  try {
    const text = JSON.stringify(value);
    // Pictures and sound (data: or blob: addresses) are too big to store, and a blob address is dead after a restart.
    if (text === undefined || text.length > MAX_SAVED_CHARS || /"(?:data|blob):/.test(text)) storage()?.removeItem(STORAGE_PREFIX + key);
    else storage()?.setItem(STORAGE_PREFIX + key, text);
  } catch { /* storage full: the value is still in memory */ }
};

const cellFor = (key: string, initial: () => unknown, save: boolean): Cell => {
  let cell = cells.get(key);
  if (!cell) {
    const saved = save ? readSaved(key) : undefined;
    cell = { value: saved === undefined ? initial() : saved, listeners: new Set() };
    cells.set(key, cell);
  }
  return cell;
};

export type KeptSetter<T> = (next: T | ((previous: T) => T)) => void;

/** The value and its setter, outside React. The setter keeps working after the page that made it is gone. */
export const keptValue = <T>(page: string, projectKey: string, name: string, initial: T | (() => T), save = false) => {
  const key = `${page}:${projectKey}:${name}`;
  const make = () => (typeof initial === 'function' ? (initial as () => T)() : initial);
  const get = () => cellFor(key, make, save).value as T;
  const set: KeptSetter<T> = (next) => {
    const cell = cellFor(key, make, save);
    const value = typeof next === 'function' ? (next as (previous: T) => T)(cell.value as T) : next;
    if (Object.is(value, cell.value)) return;
    cell.value = value;
    if (save) writeSaved(key, value);
    cell.listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    const cell = cellFor(key, make, save);
    cell.listeners.add(listener);
    return () => { cell.listeners.delete(listener); };
  };
  return { get, set, subscribe };
};

/** Drops what a page keeps for the open project, so it is read again from the project. */
export const forgetKept = (page: string): void => {
  for (const key of [...cells.keys()]) if (key.startsWith(`${page}:${project}:`)) cells.delete(key);
};

/** useState that stays when the page is closed. `save` also keeps it over a restart. */
export const useKept = <T>(page: string, name: string, initial: T | (() => T), save = false): [T, KeptSetter<T>] => {
  const projectKey = useSyncExternalStore(subscribeProject, getDraftProject, getDraftProject);
  // The first value a mount was given stays the one for it, as with useState.
  const [first] = useState(() => initial);
  const kept = keptValue<T>(page, projectKey, name, first, save);
  const value = useSyncExternalStore(useCallback((listener: () => void) => kept.subscribe(listener), [page, projectKey, name]), kept.get, kept.get); // eslint-disable-line react-hooks/exhaustive-deps
  const set = useCallback<KeptSetter<T>>((next) => kept.set(next), [page, projectKey, name]); // eslint-disable-line react-hooks/exhaustive-deps
  return [value, set];
};

/** A ref that stays when the page is closed, such as the Stop flag of a job that goes on. */
export const useKeptRef = <T>(page: string, name: string, initial: T): { current: T } => {
  const [ref] = useKept<{ current: T }>(page, name, () => ({ current: initial }));
  return ref;
};

/** Runs `change` only when the values differ from the last time, also across closing the page (a mount alone does not count). */
export const useChanged = (page: string, name: string) => {
  const ref = useKeptRef<unknown[] | null>(page, `changed:${name}`, null);
  return useCallback((values: unknown[]): boolean => {
    const last = ref.current;
    ref.current = values;
    return Boolean(last) && values.some((value, i) => !Object.is(value, last![i]));
  }, [ref]);
};
