/**
 * The photo editor's open documents and their pixels. They live here, outside
 * the page component, so leaving the Photo page and coming back keeps them.
 *
 * Pixel rules are unchanged: a canvas stays while a history state of an open
 * document references it, or while it is pinned (a paint stroke in progress);
 * `releaseUnused` frees the rest. Documents belong to one project: `reset`
 * closes them all and frees every canvas.
 */
import type { History } from './history.ts';
import { docPixelKeys } from './layers.ts';
import type { PhotoDoc } from './layers.ts';
import { PixelStore } from './pixelStore.ts';
import type { View } from './viewport.ts';

export type PhotoSession = { id: string; history: History<PhotoDoc> };

export type PhotoClipboard = { canvas: HTMLCanvasElement; x: number; y: number };

export type PhotoEditorState = {
  sessions: PhotoSession[];
  activeId: string | null;
  views: Record<string, View>;
  /** Label of the running operation; kept here so it still shows after leaving and returning. */
  busy: string | null;
  /** Goes up with every reset. */
  epoch: number;
};

type Update<T> = T | ((previous: T) => T);

const emptyState = (epoch: number): PhotoEditorState => ({ sessions: [], activeId: null, views: {}, busy: null, epoch });

export class PhotoEditorStore {
  readonly pixels = new PixelStore();
  /** Pixel keys in use that no history state references yet. */
  readonly pinned = new Set<string>();
  clipboard: PhotoClipboard | null = null;
  /** The history entry each document was last saved to Media or exported at. */
  readonly kept = new Map<string, number>();
  /** Documents read back from the project: their history does not say whether they were ever exported. */
  private restored = new Set<string>();
  private state = emptyState(0);
  private listeners = new Set<() => void>();
  private projectMark: string | null = null;

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private set<K extends 'sessions' | 'activeId' | 'views' | 'busy'>(key: K, update: Update<PhotoEditorState[K]>) {
    const next = typeof update === 'function' ? (update as (p: PhotoEditorState[K]) => PhotoEditorState[K])(this.state[key]) : update;
    if (Object.is(next, this.state[key])) return;
    // read the state again: the updater may have changed another field
    this.state = { ...this.state, [key]: next };
    this.emit();
  }

  private emit() {
    for (const listener of [...this.listeners]) listener();
  }

  setSessions = (update: Update<PhotoSession[]>) => this.set('sessions', update);
  setActiveId = (update: Update<string | null>) => this.set('activeId', update);
  setViews = (update: Update<Record<string, View>>) => this.set('views', update);
  setBusy = (update: Update<string | null>) => this.set('busy', update);

  restore(sessions: PhotoSession[]) {
    if (!sessions.length) return;
    for (const session of sessions) this.restored.add(session.id);
    this.setSessions((previous) => [...previous, ...sessions]);
    this.setActiveId((previous) => previous ?? sessions[sessions.length - 1].id);
  }

  markKept(id: string | null) {
    const session = this.state.sessions.find((entry) => entry.id === id);
    if (session) this.kept.set(session.id, session.history.entries[session.history.index].id);
  }

  /** True when closing the document would drop work that was not saved to Media or exported. */
  hasUnexported(id: string) {
    const session = this.state.sessions.find((entry) => entry.id === id);
    if (!session) return false;
    if (this.kept.get(id) === session.history.entries[session.history.index].id) return false;
    return session.history.entries.length > 1 || this.restored.has(id);
  }

  releaseUnused() {
    const live = new Set<string>(this.pinned);
    for (const session of this.state.sessions) for (const entry of session.history.entries) docPixelKeys(entry.state, live);
    return this.pixels.gc(live);
  }

  reset = () => {
    this.pinned.clear();
    this.clipboard = null;
    this.kept.clear();
    this.restored.clear();
    this.state = emptyState(this.state.epoch + 1);
    this.pixels.gc(new Set());
    this.emit();
  };

  /** `mark` identifies the project; when it changes, the documents of the previous one are closed. */
  syncProject(mark: string | null) {
    if (!mark) return;
    const previous = this.projectMark;
    this.projectMark = mark;
    if (previous !== null && previous !== mark) this.reset();
  }
}

export const photoEditor = new PhotoEditorStore();

/** Closes every photo document and frees its pixels (call when another project is opened). */
export const resetPhotoEditor = () => photoEditor.reset();
