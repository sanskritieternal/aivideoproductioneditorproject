/** The series of this window: one store, and a hook that follows it. */
import { useCallback, useEffect, useState } from 'react';
import { withListCopy } from '../services/diskCopyApp';
import { createIdbBackend } from './idbBackend';
import { createMemoryBackend, createSeriesStore, type SeriesStore } from './store';
import type { Series } from './types';

let store: SeriesStore | null = null;
let onDisk = true;
export const getSeriesStore = (): SeriesStore => {
  if (!store) {
    onDisk = typeof indexedDB !== 'undefined';
    store = createSeriesStore(onDisk ? withListCopy('series', 'series', (onCreated) => createIdbBackend(indexedDB, undefined, undefined, onCreated)) : createMemoryBackend());
  }
  return store;
};
const listeners = new Set<() => void>();
/** Tells an open page that a series was saved (also used by the agent tools). */
export const notifySeriesChanged = (): void => { listeners.forEach((listener) => listener()); };

const OPEN_KEY = 'ai-video-series-open';
const readOpen = (): string => { try { return localStorage.getItem(OPEN_KEY) || ''; } catch { return ''; } };

export const useSeries = () => {
  const [state, setState] = useState<{ loaded: boolean; error: string; all: Series[] }>({ loaded: false, error: '', all: [] });
  const [openId, setOpenId] = useState(readOpen);
  const load = useCallback(async () => {
    try { setState({ loaded: true, error: '', all: await getSeriesStore().list() }); } catch (error) {
      setState((previous) => ({ ...previous, loaded: true, error: error instanceof Error ? error.message : String(error) }));
    }
  }, []);
  useEffect(() => {
    void load();
    const listener = () => { void load(); };
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, [load]);
  const open = useCallback((id: string) => { setOpenId(id); try { localStorage.setItem(OPEN_KEY, id); } catch { /* the first series opens next time */ } }, []);
  const series = state.all.find((entry) => entry.id === openId) ?? state.all[0] ?? null;
  return { ...state, series, open, savedOnDisk: onDisk };
};
