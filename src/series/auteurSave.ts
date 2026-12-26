/** Saving an episode Blueprint into the Auteur Script Studio library and selecting it there (plan 108, stage 7). Pure: the App passes the state in and keeps the state out. */
import type { AuteurScriptState } from '../auteurScript/types.ts';
import { saveDocument, getDocumentText } from '../auteurScript/scriptLibrary.ts';
import { takeSnapshot } from '../auteurScript/versionHistory.ts';
import { blueprintName } from './blueprintName.ts';
import { findEpisode } from './series.ts';
import type { Series } from './types.ts';

/** The library name of an episode: "<Series> S01E08 - Title". An episode with no title is "<Series> S01E08". */
export const auteurLibraryName = (series: Series, episodeId: string): string => {
  const base = blueprintName(series, episodeId);
  const title = (findEpisode(series, episodeId)?.episode.title ?? '').replace(/\s+/g, ' ').trim();
  return title ? `${base} - ${title}` : base;
};

/** The saved script with exactly this name (the library compares names exactly, after trimming), or null. */
export const libraryEntryNamed = (state: Pick<AuteurScriptState, 'savedDocuments'>, name: string): { id: string; name: string } | null => {
  const wanted = String(name ?? '').trim();
  const found = (state.savedDocuments ?? []).find((entry) => entry.name === wanted);
  return found ? { id: found.id, name: found.name } : null;
};

/** Makes the script of a saved document the open script of the page. The script that was open is kept as a snapshot first, unless it is the same text. */
export const selectLibraryScript = (state: AuteurScriptState, id: string): AuteurScriptState | null => {
  const text = getDocumentText(state, id);
  if (text === null) return null;
  const kept = state.scriptText === text ? state : takeSnapshot(state, 'pre-restore');
  return { ...kept, scriptText: text };
};

/**
 * Stores `text` in the library under `name` and selects it. A name that is already in the library is replaced in place and keeps its id, so the caller
 * asks the owner first (see `libraryEntryNamed`). The folder is the series title, the tag is "series".
 */
export const saveIntoLibrary = (state: AuteurScriptState, name: string, text: string, folder?: string): { state: AuteurScriptState; id: string; replaced: boolean } | null => {
  const replaced = Boolean(libraryEntryNamed(state, name));
  const saved = saveDocument(state, name, text, folder?.trim() || undefined, ['series']);
  const entry = libraryEntryNamed(saved, name);
  if (!entry) return null;
  const selected = selectLibraryScript(saved, entry.id);
  return selected ? { state: selected, id: entry.id, replaced } : null;
};
