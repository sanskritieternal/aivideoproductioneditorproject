import type { SetStateAction } from 'react';

export type HistoryState<T> = {
  past: T[];
  present: T;
  future: T[];
  /** When the present was last changed, for joining quick changes (typing) into one step. */
  at?: number;
  /** What the last change touched, when joining is by key. */
  key?: string;
};

export const createHistoryState = <T>(initialState: T): HistoryState<T> => ({
  past: [],
  present: initialState,
  future: [],
});

const resolveHistoryUpdate = <T>(current: T, update: SetStateAction<T>): T => {
  if (typeof update === 'function') {
    return (update as (current: T) => T)(current);
  }
  return update;
};

// This is the main app's undo history for timelineClips, mediaItems, references and
// shotPrompts (see useHistoryState) — surfaces that change on every edit in a session that can
// run for hours. Unlike the app's other two undo stacks (photo-pro/history.ts,
// fusion-shared/compHistory.ts), which already cap their length, this one kept every past
// snapshot forever: a slow, unbounded memory leak over a long session.
export const DEFAULT_HISTORY_LIMIT = 100;

export const pushHistoryState = <T>(
  state: HistoryState<T>,
  update: SetStateAction<T>,
  limit: number = DEFAULT_HISTORY_LIMIT,
  /** Changes closer together than `ms` become one undo step. */
  /** With a `key`, only changes with the same key are joined; a null key never is. */
  join?: { ms: number; now: number; key?: string | null },
): HistoryState<T> => {
  const next = resolveHistoryUpdate(state.present, update);
  if (Object.is(next, state.present)) {
    return state;
  }
  if (join && join.key !== null && state.past.length > 0 && state.at !== undefined && join.now - state.at < join.ms && state.key === join.key) {
    return { past: state.past, present: next, future: [], at: join.now, ...(join.key ? { key: join.key } : {}) };
  }
  const past = [...state.past, state.present];
  if (past.length > limit) past.splice(0, past.length - limit);
  return {
    past,
    present: next,
    future: [],
    ...(join ? { at: join.now } : {}),
    ...(join?.key ? { key: join.key } : {}),
  };
};

/** Changes the present without an undo step: for bookkeeping that follows another change. */
export const amendHistoryState = <T>(state: HistoryState<T>, update: SetStateAction<T>): HistoryState<T> => {
  const next = resolveHistoryUpdate(state.present, update);
  return Object.is(next, state.present) ? state : { ...state, present: next };
};

export const undoHistoryState = <T>(state: HistoryState<T>): HistoryState<T> => {
  if (state.past.length === 0) {
    return state;
  }
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future],
  };
};

export const redoHistoryState = <T>(state: HistoryState<T>): HistoryState<T> => {
  if (state.future.length === 0) {
    return state;
  }
  const next = state.future[0];
  return {
    past: [...state.past, state.present],
    present: next,
    future: state.future.slice(1),
  };
};

export const resetHistoryState = <T>(nextState: T): HistoryState<T> => createHistoryState(nextState);
