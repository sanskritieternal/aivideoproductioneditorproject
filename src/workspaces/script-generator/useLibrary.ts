import { useCallback, useEffect, useState } from 'react';
import { createIdbBackend } from '../../scriptgen/idbBackend.ts';
import { withKeyedCopy } from '../../services/diskCopyApp.ts';
import { seedMusicIfNeeded } from '../../scriptgen/music.ts';
import { addCinematicGenresIfNeeded, addSocialExtrasIfNeeded, fillVariationLinesIfNeeded, seedLibraryIfEmpty } from '../../scriptgen/seed.ts';
import { createMemoryBackend, createScriptGenStore, type ScriptGenStore } from '../../scriptgen/store.ts';
import { EMPTY_SETTINGS, type ExtraDefinition, type MusicStyle, type Niche, type Run, type ScriptGenSettings, type Structure, type VisualStyle } from '../../scriptgen/types.ts';

let store: ScriptGenStore | null = null;

/** The one Script Generator store for this window (the browser database, or memory when the browser has none). */
export const getScriptGenStore = (): ScriptGenStore => {
  if (!store) {
    let backend;
    try { backend = typeof indexedDB !== 'undefined'
      ? withKeyedCopy('script-generator', 'Script Generator', ['niches', 'structures', 'styles', 'extras', 'music', 'runs', 'settings'], (onCreated) => createIdbBackend(indexedDB, undefined, onCreated))
      : createMemoryBackend(); } catch { backend = createMemoryBackend(); }
    store = createScriptGenStore(backend);
  }
  return store;
};

const listeners = new Set<() => void>();
/** Tells every open Library page that something was saved. */
export const notifyLibraryChanged = (): void => { listeners.forEach((listener) => listener()); };

export type Library = {
  loaded: boolean;
  error: string;
  niches: Niche[];
  structures: Structure[];
  styles: VisualStyle[];
  extras: ExtraDefinition[];
  music: MusicStyle[];
  runs: Run[];
  settings: ScriptGenSettings;
  reload: () => void;
};

export const useLibrary = (): Library => {
  const [state, setState] = useState<Omit<Library, 'reload'>>({ loaded: false, error: '', niches: [], structures: [], styles: [], extras: [], music: [], runs: [], settings: EMPTY_SETTINGS() });
  const load = useCallback(async () => {
    try {
      const current = getScriptGenStore();
      try { await seedLibraryIfEmpty(current); } catch { /* an empty Library is still usable; the old folder can be imported by hand */ }
      try { await fillVariationLinesIfNeeded(current); } catch { /* the style page still shows base line plus words */ }
      try { await addCinematicGenresIfNeeded(current); } catch { /* the genre niches can be added by hand or by importing the folder */ }
      try { await addSocialExtrasIfNeeded(current); } catch { /* the social extras can be made by hand in the Library */ }
      try { await seedMusicIfNeeded(current); } catch { /* the music list can be filled by hand */ }
      const [niches, structures, styles, extras, music, runs, settings] = await Promise.all([current.niches.list(), current.structures.list(), current.styles.list(), current.extras.list(), current.music.list(), current.runs.list(), current.getSettings()]);
      setState({ loaded: true, error: '', niches, structures, styles, extras, music, runs, settings });
    } catch (error) {
      setState((previous) => ({ ...previous, loaded: true, error: error instanceof Error ? error.message : String(error) }));
    }
  }, []);
  useEffect(() => {
    void load();
    const listener = () => { void load(); };
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, [load]);
  return { ...state, reload: () => { void load(); } };
};
