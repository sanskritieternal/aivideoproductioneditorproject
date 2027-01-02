import { useCallback, useMemo, useRef, useState } from 'react';
import { createUndoStack, type PushOptions, type UndoStackOptions } from '../core/undoStack';

/**
 * React hook wrapping `createUndoStack` (PKG-20) so workspaces without undo
 * (Moodboard, Design, Previs, Auteur Library, SceneWall) share one history contract.
 */
export function useUndoStack<T>(initial: T, options: UndoStackOptions<T> = {}) {
  const stackRef = useRef(createUndoStack<T>(initial, options));
  const [, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const push = useCallback((next: T, pushOptions?: PushOptions) => {
    stackRef.current.push(next, pushOptions);
    bump();
  }, [bump]);

  const undo = useCallback((): T | null => {
    const value = stackRef.current.undo();
    if (value !== null) bump();
    return value;
  }, [bump]);

  const redo = useCallback((): T | null => {
    const value = stackRef.current.redo();
    if (value !== null) bump();
    return value;
  }, [bump]);

  const clear = useCallback((nextInitial?: T) => {
    stackRef.current.clear(nextInitial);
    bump();
  }, [bump]);

  return useMemo(() => ({
    current: stackRef.current.current(),
    canUndo: stackRef.current.canUndo(),
    canRedo: stackRef.current.canRedo(),
    historyLabels: stackRef.current.historyLabels(),
    push,
    undo,
    redo,
    clear,
  }), [push, undo, redo, clear]);
}
