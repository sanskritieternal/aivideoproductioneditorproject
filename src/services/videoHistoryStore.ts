/**
 * Lightweight, per-project persistent history for Video Generation (Option B).
 *
 * Stores metadata and non-inline URLs only (never large `data:video/` blobs)
 * so reloads keep recent clips & prompts without risking browser storage quotas.
 */

export const VIDEO_HISTORY_PREFIX = 'video_generation_history_v1';
export const VIDEO_HISTORY_LIMIT = 20;

export type VideoHistoryEntry = {
  id: string;
  name: string;
  url: string;
  prompt: string;
  modelId: string;
  modelLabel?: string;
  aspectRatio?: string;
  durationSeconds?: number;
  createdAt: string;
};

type KeyValueStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export const videoHistoryStorageKey = (projectPath?: string | null, projectName?: string | null): string => {
  if (projectPath) return `${VIDEO_HISTORY_PREFIX}:${projectPath}`;
  if (projectName) return `${VIDEO_HISTORY_PREFIX}:name:${projectName}`;
  return VIDEO_HISTORY_PREFIX;
};

const isStorableVideoUrl = (url: string): boolean => {
  if (!url || typeof url !== 'string') return false;
  if (/^data:video\//i.test(url)) return false;
  return true;
};

export function loadVideoHistory(store: KeyValueStore | null, key: string): VideoHistoryEntry[] {
  if (!store) return [];
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is VideoHistoryEntry => Boolean(entry && typeof entry.id === 'string' && typeof entry.url === 'string' && isStorableVideoUrl(entry.url)))
      .slice(0, VIDEO_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function appendVideoHistory(
  current: VideoHistoryEntry[],
  entry: VideoHistoryEntry,
  store?: KeyValueStore | null,
  key?: string,
): VideoHistoryEntry[] {
  if (!isStorableVideoUrl(entry.url)) return current;
  const deduped = current.filter((item) => item.url !== entry.url);
  const next = [entry, ...deduped].slice(0, VIDEO_HISTORY_LIMIT);
  if (store && key) {
    try {
      store.setItem(key, JSON.stringify(next));
    } catch {
      // Storage unavailable or full — keep in-memory history intact.
    }
  }
  return next;
}

export function clearVideoHistory(store: KeyValueStore | null, key: string): VideoHistoryEntry[] {
  if (store) {
    try {
      store.removeItem(key);
    } catch {
      // ignore
    }
  }
  return [];
}
