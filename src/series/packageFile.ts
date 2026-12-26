/** A series package: one file to hand a series (world book, map, stages, cast pictures) to another computer (plan 108, stage 15). Pure. */
import { parseBackup, readSeries } from './store.ts';
import type { Series } from './types.ts';

export const PACKAGE_KIND = 'ai-video-series-package';
export const PACKAGE_VERSION = 2;
const BACKUP_KIND = 'ai-video-series-backup';

/**
 * The package text for one or more series. Everything of the series stays as it is (world book, map picture, pins, stages, cast pictures, relations).
 * Not inside: the project folders. `folder` and the `sends` of each episode (paths to projects on this computer) are left out, because they
 * mean nothing on another computer.
 */
export const exportPackage = (series: Series | Series[], now: string = new Date().toISOString()): string => {
  const list = (Array.isArray(series) ? series : [series]).map((entry) => {
    const { folder: _folder, ...rest } = entry;
    return { ...rest, seasons: entry.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => ({ ...episode, sends: [] })) })) };
  });
  return JSON.stringify({ kind: PACKAGE_KIND, version: PACKAGE_VERSION, savedAt: now, series: list }, null, 1);
};

export const packageName = (series: Series[], now: string = new Date().toISOString()): string =>
  `${series.length === 1 ? series[0].title.replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'series' : 'series'}_package_${now.slice(0, 10)}.json`;

export type PackageInfo = { kind: 'package' | 'backup'; version: number; series: Array<{ id: string; title: string; seasons: number; episodes: number; cast: number; stages: number }> };

const parse = (text: string): { kind?: unknown; version?: unknown; series?: unknown } | null => {
  try { const data = JSON.parse(String(text).replace(/^\uFEFF/, '')); return data && typeof data === 'object' ? data : null; } catch { return null; }
};

/** What a file holds, without importing it (for the confirm step). Throws a plain message when it is not a series file. */
export const readPackageInfo = (text: string): PackageInfo => {
  const series = readAll(text);
  const data = parse(text)!;
  return {
    kind: data.kind === BACKUP_KIND ? 'backup' : 'package', version: Number(data.version) || 1,
    series: series.map((entry) => ({ id: entry.id, title: entry.title, seasons: entry.seasons.length, episodes: entry.seasons.reduce((sum, season) => sum + season.episodes.length, 0), cast: entry.cast.length, stages: Object.keys(entry.worldbook.stages ?? {}).length })),
  };
};

const readAll = (text: string): Series[] => {
  const data = parse(text);
  if (!data) throw new Error('This file is not a series package. It cannot be read.');
  if (data.kind === BACKUP_KIND) return parseBackup(text);
  if (data.kind !== PACKAGE_KIND || !Array.isArray(data.series)) throw new Error('This file is not a series package.');
  if (Number(data.version) > PACKAGE_VERSION) throw new Error('This package is from a newer version of the app. Update the app first.');
  const series = data.series.map(readSeries).filter((entry): entry is Series => Boolean(entry));
  if (!series.length) throw new Error('There is no series in this file.');
  return series;
};

/**
 * The series of a package (or of an older backup file) ready to save. Nothing that is here is overwritten: a series whose id is
 * already taken (by an existing series, or by an earlier one in the same file) comes in as a copy titled "... (imported)" with a fresh id.
 */
export const importPackage = (text: string, existingIds: Iterable<string>, freshId: () => string): Series[] => {
  const taken = new Set(existingIds);
  const all = readAll(text);
  const inFile = new Set(all.map((entry) => entry.id));
  return all.map((entry) => {
    if (!taken.has(entry.id)) { taken.add(entry.id); return entry; }
    let id = freshId();
    while (taken.has(id) || inFile.has(id)) id = freshId();
    taken.add(id);
    return { ...entry, id, title: `${entry.title} (imported)` };
  });
};
