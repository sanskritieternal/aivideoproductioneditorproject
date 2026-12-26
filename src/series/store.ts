/** Where series are kept: one record for each series, on this computer, with a backup file. The place is passed in, so tests can use a Map. */
import type { Series } from './types.ts';
import { readWorldbook } from './worldbook.ts';

export type SeriesBackend = {
  getAll: () => Promise<unknown[]>;
  put: (id: string, value: unknown) => Promise<void>;
  remove: (id: string) => Promise<void>;
};
export const createMemoryBackend = (data: Map<string, unknown> = new Map()): SeriesBackend => ({
  getAll: async () => [...data.values()].map((value) => structuredClone(value)),
  put: async (id, value) => { data.set(id, structuredClone(value)); },
  remove: async (id) => { data.delete(id); },
});

const isText = (value: unknown): value is string => typeof value === 'string';
const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') : []) as Record<string, unknown>[];

/** A record from the store or a file with every field in place. Null when it is not a series. */
export const readSeries = (value: unknown): Series | null => {
  const data = value as Partial<Series> | null;
  if (!data || typeof data !== 'object' || !isText(data.id) || !data.id || !isText(data.title) || !Array.isArray(data.seasons)) return null;
  const read = readWorldbook((data as { worldbook?: unknown }).worldbook, isText(data.world) ? data.world : '');
  // A writer that only knows the old text field (an agent tool, an old backup) wins when its text differs from the notes.
  const worldbook = isText(data.world) && data.world !== '' && data.world !== read.notes ? { ...read, notes: data.world } : read;
  return {
    ...data,
    version: 2, id: data.id, title: data.title,
    worldbook, world: worldbook.notes, scriptMode: data.scriptMode === 'plain' || data.scriptMode === 'auteur' ? data.scriptMode : 'plain-blueprint',
    genreId: data.genreId || '', language: data.language || 'hi', episodeSeconds: Number(data.episodeSeconds) > 0 ? Number(data.episodeSeconds) : 90, idea: data.idea || '',
    createdAt: data.createdAt || '', updatedAt: data.updatedAt || '',
    cast: list(data.cast).filter((member) => isText(member.id) && isText(member.name)).map((member) => ({ description: '', kind: 'character', ...member, looks: list(member.looks) })) as unknown as Series['cast'],
    seasons: list(data.seasons).map((season, at) => ({
      goal: '', title: `Season ${at + 1}`, ...season,
      episodes: list(season.episodes).filter((episode) => isText(episode.id)).map((episode) => ({ title: '', goal: '', hook: '', turn: '', payoff: '', cliffhanger: '', source: '', script: '', ...episode, openSecrets: Array.isArray(episode.openSecrets) ? episode.openSecrets : [], looks: list(episode.looks), sends: list(episode.sends) })),
    })) as unknown as Series['seasons'],
  };
};

export type SeriesStore = {
  list: () => Promise<Series[]>;
  get: (id: string) => Promise<Series | null>;
  save: (series: Series) => Promise<Series>;
  /** Reads the newest record and changes it, one change after the other, so two changes cannot overwrite each other. */
  update: (id: string, change: (series: Series) => Series) => Promise<Series>;
  remove: (id: string) => Promise<void>;
  /** Writes a record exactly as it is (used by restore). */
  put: (series: Series) => Promise<void>;
};

export const createSeriesStore = (backend: SeriesBackend, now: () => string = () => new Date().toISOString()): SeriesStore => {
  let queue: Promise<unknown> = Promise.resolve();
  const next = <T>(work: () => Promise<T>): Promise<T> => {
    const result = queue.then(work, work);
    queue = result.catch(() => undefined);
    return result;
  };
  const list = async () => (await backend.getAll()).map(readSeries).filter((series): series is Series => Boolean(series)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const get = async (id: string) => (await list()).find((series) => series.id === id) ?? null;
  const write = async (series: Series) => { const saved = { ...series, updatedAt: now() }; await backend.put(saved.id, saved); return saved; };
  return {
    list, get,
    save: (series) => next(() => write(series)),
    update: (id, change) => next(async () => {
      const found = await get(id);
      if (!found) throw new Error('This series is not there any more.');
      const changed = change(found);
      return changed === found ? found : write(changed);
    }),
    remove: (id) => next(() => backend.remove(id)),
    put: (series) => next(() => backend.put(series.id, series)),
  };
};

// ---- backup --------------------------------------------------------------------------------------------------------------------

const KIND = 'ai-video-series-backup';
export const makeBackup = (series: Series[], now: string = new Date().toISOString()): string => JSON.stringify({ kind: KIND, version: 2, savedAt: now, series }, null, 1);
export const backupName = (series: Series[], now: string = new Date().toISOString()): string => `${series.length === 1 ? series[0].title.replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'series' : 'all_series'}_${now.slice(0, 10)}.json`;
export const parseBackup = (text: string): Series[] => {
  let data: { kind?: unknown; version?: unknown; series?: unknown } | null = null;
  try { data = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { /* said below */ }
  if (data?.kind !== KIND || !Array.isArray(data.series)) throw new Error('This file is not a series backup.');
  if (Number(data.version) > 2) throw new Error('This backup is from a newer version of the app. Update the app first.');
  const series = data.series.map(readSeries).filter((entry): entry is Series => Boolean(entry));
  if (!series.length) throw new Error('There is no series in this file.');
  return series;
};

const same = (a: Series, b: Series): boolean => JSON.stringify({ ...a, updatedAt: '' }) === JSON.stringify({ ...b, updatedAt: '' });
/** Puts the series of a backup back. A series that is here and differs is never replaced: the one from the file comes in as a copy. */
export const restoreBackup = async (store: SeriesStore, series: Series[], freshId: () => string): Promise<{ added: number; copies: number; same: number }> => {
  const result = { added: 0, copies: 0, same: 0 };
  for (const entry of series) {
    const here = await store.get(entry.id);
    if (!here) { await store.put(entry); result.added += 1; } else if (same(here, entry)) result.same += 1;
    else { await store.put({ ...entry, id: freshId(), title: `${entry.title} (from backup)` }); result.copies += 1; }
  }
  return result;
};
