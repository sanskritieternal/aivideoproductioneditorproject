/**
 * Typed Studio EventBus (PKG-20).
 *
 * Pure TypeScript pub/sub backbone allowing decoupled modules (Project Hub,
 * Image/Video workbenches, Asset Library, QC Gate, Activity Inbox) to react
 * to studio events without circular imports or prop drilling through App.tsx.
 */

export type StudioEventMap = {
  'project:opened': { path: string | null; name: string };
  'project:closed': { path: string | null };
  'shot:updated': { shotId: string; sceneNumber?: number };
  'asset:created': { assetId: string; kind: string; source?: string };
  'generation:completed': { kind: 'image' | 'video' | 'audio' | 'world'; id: string; provider: string; model?: string };
  'qc:updated': { ready: boolean; blockerCount: number; warningCount: number };
  'notification:push': { level: 'info' | 'success' | 'warning' | 'error'; message: string };
};

export type StudioEventKey = keyof StudioEventMap;
export type StudioEventListener<K extends StudioEventKey> = (payload: StudioEventMap[K]) => void;

export type StudioEventBus = {
  on<K extends StudioEventKey>(event: K, listener: StudioEventListener<K>): () => void;
  once<K extends StudioEventKey>(event: K, listener: StudioEventListener<K>): () => void;
  emit<K extends StudioEventKey>(event: K, payload: StudioEventMap[K]): void;
  clear(event?: StudioEventKey): void;
  listenerCount(event: StudioEventKey): number;
};

export function createStudioEventBus(): StudioEventBus {
  const listeners = new Map<StudioEventKey, Set<StudioEventListener<never>>>();

  const bucket = <K extends StudioEventKey>(event: K): Set<StudioEventListener<K>> => {
    let set = listeners.get(event) as Set<StudioEventListener<K>> | undefined;
    if (!set) {
      set = new Set<StudioEventListener<K>>();
      listeners.set(event, set as unknown as Set<StudioEventListener<never>>);
    }
    return set;
  };

  return {
    on(event, listener) {
      const set = bucket(event);
      set.add(listener);
      return () => { set.delete(listener); };
    },
    once(event, listener) {
      const off = this.on(event, (payload) => {
        off();
        listener(payload);
      });
      return off;
    },
    emit(event, payload) {
      const set = listeners.get(event) as Set<StudioEventListener<typeof event>> | undefined;
      if (!set || set.size === 0) return;
      for (const fn of [...set]) {
        try {
          fn(payload);
        } catch {
          // One subscriber error must never break other listeners.
        }
      }
    },
    clear(event) {
      if (event) listeners.delete(event);
      else listeners.clear();
    },
    listenerCount(event) {
      return listeners.get(event)?.size ?? 0;
    },
  };
}

/** Shared singleton bus for the running Studio window. */
export const studioEventBus = createStudioEventBus();
