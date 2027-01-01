/**
 * Reactive Project Context Store (PKG-20).
 *
 * Lightweight, dependency-free store that keeps active project identity,
 * dirty state, and last QC status synchronized across decoupled workspaces
 * via `StudioEventBus` without requiring extra prop drilling through App.tsx.
 */

import { studioEventBus, type StudioEventBus } from './eventBus.ts';

export type ProjectContextState = {
  path: string | null;
  name: string;
  dirty: boolean;
  lastSavedAt: number | null;
  qc: { ready: boolean; blockerCount: number; warningCount: number } | null;
  revision: number;
};

export type ProjectContextListener = (state: ProjectContextState) => void;

export type ProjectContextStore = {
  getState(): ProjectContextState;
  setProject(path: string | null, name: string): void;
  clearProject(): void;
  markDirty(): void;
  markSaved(at?: number): void;
  subscribe(listener: ProjectContextListener): () => void;
  dispose(): void;
};

const INITIAL_STATE: ProjectContextState = {
  path: null,
  name: '',
  dirty: false,
  lastSavedAt: null,
  qc: null,
  revision: 0,
};

export function createProjectContextStore(bus: StudioEventBus = studioEventBus): ProjectContextStore {
  let state: ProjectContextState = { ...INITIAL_STATE };
  const listeners = new Set<ProjectContextListener>();

  const emit = (patch: Partial<ProjectContextState>) => {
    state = { ...state, ...patch, revision: state.revision + 1 };
    for (const listener of [...listeners]) {
      try {
        listener(state);
      } catch {
        // Isolate subscriber errors so every view stays updated.
      }
    }
  };

  const unsubs = [
    bus.on('project:opened', ({ path, name }) => {
      emit({ path, name, dirty: false, qc: null });
    }),
    bus.on('project:closed', () => {
      emit({ ...INITIAL_STATE });
    }),
    bus.on('shot:updated', () => {
      if (state.path !== null || state.name) emit({ dirty: true });
    }),
    bus.on('qc:updated', (qc) => {
      emit({ qc });
    }),
  ];

  return {
    getState() {
      return state;
    },
    setProject(path, name) {
      bus.emit('project:opened', { path, name });
    },
    clearProject() {
      bus.emit('project:closed', { path: state.path });
    },
    markDirty() {
      if (!state.dirty) emit({ dirty: true });
    },
    markSaved(at = Date.now()) {
      emit({ dirty: false, lastSavedAt: at });
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    dispose() {
      for (const off of unsubs) off();
      listeners.clear();
    },
  };
}

/** Shared singleton project context store for the running Studio window. */
export const projectContextStore = createProjectContextStore();
