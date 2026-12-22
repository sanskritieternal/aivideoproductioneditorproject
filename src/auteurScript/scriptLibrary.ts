/**
 * Auteur Script Studio — a small, pure "script library": save the current script text under a
 * name/folder/tags, list what has been saved, load one back, delete one, search and filter by tag.
 * Mirrors the Choreography page's score library (`src/choreography/scoreLibrary.ts`): plain data
 * in/data out, nothing mutated, and it only touches `AuteurScriptState.savedDocuments`.
 */
import type { AuteurSavedDocument, AuteurScriptState } from './types.ts';

export interface SavedDocumentSummary {
  id: string;
  name: string;
  updatedAt: string;
  folder?: string;
  tags?: string[];
}

let counter = 0;

/** A short id, unique within one running app — good enough for a local list of saved scripts. */
const nextId = (): string => {
  counter += 1;
  return `auteur-doc-${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
};

/**
 * Saves `scriptText` under `name`. A new name adds a new entry; a name that matches an existing
 * saved document (case-sensitive, exact match) overwrites that entry's text, folder, tags and
 * `updatedAt` in place, keeping its original id. Returns a new state; `state` is never mutated.
 */
export function saveDocument(state: AuteurScriptState, name: string, scriptText: string, folder?: string, tags?: string[]): AuteurScriptState {
  const trimmedName = (name || '').trim() || 'Untitled script';
  const existing = state.savedDocuments ?? [];
  const updatedAt = new Date().toISOString();
  const matchIndex = existing.findIndex((entry) => entry.name === trimmedName);
  const cleanTags = tags?.length ? tags : undefined;

  if (matchIndex >= 0) {
    const next = existing.slice();
    next[matchIndex] = { ...next[matchIndex], scriptText, updatedAt, ...(folder ? { folder } : { folder: undefined }), ...(cleanTags ? { tags: cleanTags } : { tags: undefined }) };
    return { ...state, savedDocuments: next };
  }

  const entry: AuteurSavedDocument = { id: nextId(), name: trimmedName, scriptText, updatedAt, ...(folder ? { folder } : {}), ...(cleanTags ? { tags: cleanTags } : {}) };
  return { ...state, savedDocuments: [...existing, entry] };
}

/** Removes the saved document with this id, if any. Returns a new state; a missing id is a no-op. */
export function deleteDocument(state: AuteurScriptState, id: string): AuteurScriptState {
  const existing = state.savedDocuments ?? [];
  if (!existing.some((entry) => entry.id === id)) return state;
  return { ...state, savedDocuments: existing.filter((entry) => entry.id !== id) };
}

/** The saved documents' id/name/updatedAt/folder/tags only (no script text), newest first. */
export function listDocuments(state: AuteurScriptState): SavedDocumentSummary[] {
  const existing = state.savedDocuments ?? [];
  return existing
    .map(({ id, name, updatedAt, folder, tags }) => ({ id, name, updatedAt, ...(folder ? { folder } : {}), ...(tags?.length ? { tags } : {}) }))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

/** The script text of a saved document by id, or null when there is no saved document with that id. */
export function getDocumentText(state: AuteurScriptState, id: string): string | null {
  const existing = state.savedDocuments ?? [];
  const found = existing.find((entry) => entry.id === id);
  return found ? found.scriptText : null;
}

/** Case-insensitive substring match on `name` or any of `tags`. An empty/blank query returns every
 * saved document (newest first, matching listDocuments' order but with full documents). */
export function searchDocuments(state: AuteurScriptState, query: string): AuteurSavedDocument[] {
  const existing = (state.savedDocuments ?? []).slice().sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  const needle = (query || '').trim().toLowerCase();
  if (!needle) return existing;
  return existing.filter((entry) => entry.name.toLowerCase().includes(needle) || (entry.tags ?? []).some((tag) => tag.toLowerCase().includes(needle)));
}

/** Documents carrying this tag, case-insensitive exact tag match, newest first. */
export function filterDocumentsByTag(state: AuteurScriptState, tag: string): AuteurSavedDocument[] {
  const needle = (tag || '').trim().toLowerCase();
  const existing = (state.savedDocuments ?? []).slice().sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  if (!needle) return [];
  return existing.filter((entry) => (entry.tags ?? []).some((entryTag) => entryTag.toLowerCase() === needle));
}
