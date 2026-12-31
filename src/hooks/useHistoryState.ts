import { useState, useCallback, type Dispatch, type SetStateAction } from 'react';
import {
  amendHistoryState,
  createHistoryState,
  pushHistoryState,
  redoHistoryState,
  resetHistoryState,
  undoHistoryState,
  type HistoryState,
} from '../utils/historyState';

export const useHistoryState = <T>(
  initialState: T,
  limit?: number,
  /** Changes closer together than this many ms are one undo step. */
  joinMs?: number,
  /** Names what a change touched; then only changes with the same name are joined. */
  joinKey?: (before: T, after: T) => string | null,
): [T, Dispatch<SetStateAction<T>>, () => void, () => void, boolean, boolean, (newState: T) => void, Dispatch<SetStateAction<T>>] => {
  const [state, setState] = useState<HistoryState<T>>(() => createHistoryState(initialState));

  const set = useCallback<Dispatch<SetStateAction<T>>>((newState) => {
    const now = Date.now();
    setState((currentState) => {
      const next = typeof newState === 'function' ? (newState as (value: T) => T)(currentState.present) : newState;
      return pushHistoryState(currentState, next, limit, joinMs ? { ms: joinMs, now, ...(joinKey ? { key: joinKey(currentState.present, next) } : {}) } : undefined);
    });
  }, [limit, joinMs, joinKey]);

  const amend = useCallback<Dispatch<SetStateAction<T>>>((newState) => {
    setState((currentState) => amendHistoryState(currentState, newState));
  }, []);

  const undo = useCallback(() => {
    setState((currentState) => undoHistoryState(currentState));
  }, []);

  const redo = useCallback(() => {
    setState((currentState) => redoHistoryState(currentState));
  }, []);

  const reset = useCallback((newState: T) => {
    setState(resetHistoryState(newState));
  }, []);

  const canUndo = state.past.length > 0;
  const canRedo = state.future.length > 0;

  return [state.present, set, undo, redo, canUndo, canRedo, reset, amend];
};
