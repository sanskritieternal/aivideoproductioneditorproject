/**
 * Choreography Sketchbook — a small, pure "score library": save the current score under a name,
 * list what has been saved, load one back, delete one. Everything here is plain data in/data out
 * (no DOM, no React, no IPC) so it is fully unit-testable, and it only touches the
 * `ChoreographyState.savedScores` field — nothing else in the state is read or changed.
 */
import type { ChoreographyState, SavedChoreographyScore } from './types.ts';

export interface SavedScoreSummary {
  id: string;
  name: string;
  updatedAt: string;
}

let counter = 0;

/** A short id that is unique within one running app (time + an incrementing counter + a little
 * randomness) — good enough for a local list of saved scores; not meant to be globally unique. */
const nextId = (): string => {
  counter += 1;
  return `score-${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
};

/**
 * Saves `scoreText` under `name`. A new name adds a new entry; a name that matches an existing
 * saved score (case-sensitive, exact match) overwrites that entry's text and `updatedAt` in
 * place, keeping its original id. Returns a new state; `state` itself is never mutated.
 */
export function saveScore(state: ChoreographyState, name: string, scoreText: string): ChoreographyState {
  const trimmedName = (name || '').trim() || 'Untitled score';
  const existing = state.savedScores ?? [];
  const updatedAt = new Date().toISOString();
  const matchIndex = existing.findIndex((entry) => entry.name === trimmedName);

  if (matchIndex >= 0) {
    const next = existing.slice();
    next[matchIndex] = { ...next[matchIndex], scoreText, updatedAt };
    return { ...state, savedScores: next };
  }

  const entry: SavedChoreographyScore = { id: nextId(), name: trimmedName, scoreText, updatedAt };
  return { ...state, savedScores: [...existing, entry] };
}

/** Removes the saved score with this id, if any. Returns a new state; a missing id is a no-op. */
export function deleteScore(state: ChoreographyState, id: string): ChoreographyState {
  const existing = state.savedScores ?? [];
  if (!existing.some((entry) => entry.id === id)) return state;
  return { ...state, savedScores: existing.filter((entry) => entry.id !== id) };
}

/** The saved scores' id/name/updatedAt only (no score text), newest first. */
export function listScores(state: ChoreographyState): SavedScoreSummary[] {
  const existing = state.savedScores ?? [];
  return existing
    .map(({ id, name, updatedAt }) => ({ id, name, updatedAt }))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

/** The score text of a saved score by id, or null when there is no saved score with that id. */
export function getScoreText(state: ChoreographyState, id: string): string | null {
  const existing = state.savedScores ?? [];
  const found = existing.find((entry) => entry.id === id);
  return found ? found.scoreText : null;
}
