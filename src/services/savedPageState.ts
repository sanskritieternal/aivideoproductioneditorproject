// Settings of a page that are kept with the project (module data in "extras"), so leaving the page does not lose them
// (audit F-0148). The value is read from the project every time: opening another project shows that project's own.
import { useState } from 'react';

export type PageStore = Record<string, unknown>;
export type ChangePageStore = (change: (prev: unknown) => PageStore) => void;

const asStore = (value: unknown): PageStore => (value && typeof value === 'object' && !Array.isArray(value) ? (value as PageStore) : {});

export const withField = <T,>(prev: unknown, key: string, update: T | ((current: T) => T), fallback: T): PageStore => {
  const store = asStore(prev);
  const current = (store[key] as T | undefined) ?? fallback;
  return { ...store, [key]: typeof update === 'function' ? (update as (value: T) => T)(current) : update };
};

/** Like useState, over one field of a saved store. Nothing is written until the person changes something. */
export function useSavedField<T>(saved: unknown, key: string, fallback: T, change?: ChangePageStore) {
  const [local, setLocal] = useState<PageStore>({});
  const value = (asStore(change ? saved : local)[key] as T | undefined) ?? fallback;
  const set = (update: T | ((current: T) => T)) => {
    const apply = (prev: unknown) => withField(prev, key, update, fallback);
    if (change) change(apply);
    else setLocal(apply);
  };
  return [value, set] as const;
}
