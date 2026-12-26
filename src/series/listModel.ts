/** The series list page (plan 108, stage 2): status, search, filter, sort, rename, duplicate, archive and attach. Pure. */
import { episodeState, newEpisode, newSeason, newId } from './series.ts';
import type { Series, SeriesStatus } from './types.ts';
/** For search only: case and accents do not matter (marks of a script such as Hindi are dropped on both sides). */
const fold = (text: string): string => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

export type ListFilter = 'all' | 'active' | 'paused' | 'finished' | 'archived';
export type ListSort = 'saved' | 'name' | 'episodes';
export const FILTERS: Array<{ id: ListFilter; name: string }> = [{ id: 'all', name: 'All' }, { id: 'active', name: 'Active' }, { id: 'paused', name: 'Paused' }, { id: 'finished', name: 'Finished' }, { id: 'archived', name: 'Archived' }];

/** Archived wins over the status the owner set. */
export const listStatus = (series: Series): SeriesStatus | 'archived' => (series.archivedAt ? 'archived' : series.status ?? 'active');

export const allEpisodes = (series: Series) => series.seasons.flatMap((season) => season.episodes);
export const seriesStats = (series: Series) => {
  const episodes = allEpisodes(series);
  const filmed = episodes.filter((episode) => { const state = episodeState(episode); return state === 'Final' || state === 'Finished'; }).length;
  return { seasons: series.seasons.length, episodes: episodes.length, filmed, percent: episodes.length ? Math.round((filmed / episodes.length) * 100) : 0 };
};

/** Search looks at the name, the language code, the idea and the genre. Plain letters: case and accents do not matter. */
export const filterSeries = (list: Series[], filter: ListFilter, query: string): Series[] => {
  const q = fold(query);
  return list.filter((series) => {
    const status = listStatus(series);
    if (filter !== 'all' && status !== filter) return false;
    return !q || fold([series.title, series.language, series.idea, series.genreId].join(' ')).includes(q);
  });
};
export const sortSeries = (list: Series[], by: ListSort): Series[] => [...list].sort((a, b) => (by === 'name' ? a.title.localeCompare(b.title) : by === 'episodes' ? seriesStats(b).episodes - seriesStats(a).episodes : b.updatedAt.localeCompare(a.updatedAt)));
export const countByFilter = (list: Series[]): Record<ListFilter, number> => ({
  all: list.length, active: list.filter((s) => listStatus(s) === 'active').length, paused: list.filter((s) => listStatus(s) === 'paused').length,
  finished: list.filter((s) => listStatus(s) === 'finished').length, archived: list.filter((s) => listStatus(s) === 'archived').length,
});

export const renameSeries = (series: Series, title: string): Series => ({ ...series, title: title.trim() || series.title });
export const setStatus = (series: Series, status: SeriesStatus): Series => ({ ...series, status });
export const archiveSeries = (series: Series, now: string): Series => ({ ...series, archivedAt: now });
export const unarchiveSeries = (series: Series): Series => { const { archivedAt: _gone, ...rest } = series; return rest; };

/** A copy of the record: world, cast, seasons and scripts. No episode has been sent (the project folders are not copied), and nothing is promoted yet. */
export const duplicateSeries = (series: Series, now: string, freshId: () => string = () => newId('series')): Series => {
  const copy = structuredClone(series);
  const { archivedAt: _gone, ...rest } = copy;
  return {
    ...rest, id: freshId(), title: `${series.title} copy`, createdAt: now, updatedAt: now, status: 'active', folder: undefined,
    promotions: [],
    seasons: rest.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => ({ ...episode, sends: [], finished: false, progress: undefined, fidelity: undefined, cost: undefined })) })),
  };
};

export type AttachItem = { path: string; name: string; season: number; episode: number };
/** Puts saved projects into the series as episodes. The project folders are not moved; the project gets its link when it is opened next. */
export const attachProjects = (series: Series, items: AttachItem[], now: string): { series: Series; added: number; skipped: string[] } => {
  let next = series;
  let added = 0;
  const skipped: string[] = [];
  const known = new Set(allEpisodes(series).flatMap((episode) => episode.sends.map((send) => send.projectPath)));
  for (const item of [...items].sort((a, b) => a.season - b.season || a.episode - b.episode)) {
    if (known.has(item.path)) { skipped.push(`${item.name} is already in this series.`); continue; }
    while (next.seasons.length < item.season) next = { ...next, seasons: [...next.seasons, newSeason(next.seasons.length + 1)] };
    const season = next.seasons[item.season - 1];
    const at = Math.min(Math.max(1, item.episode), season.episodes.length + 1) - 1;
    const made = newEpisode({ title: item.name, sends: [{ at: now, stage: 'draft', projectPath: item.path, projectName: item.name, fingerprint: '' }] });
    const episodes = [...season.episodes.slice(0, at), made, ...season.episodes.slice(at)];
    next = { ...next, seasons: next.seasons.map((entry, index) => (index === item.season - 1 ? { ...entry, episodes } : entry)) };
    known.add(item.path);
    added += 1;
  }
  return { series: next, added, skipped };
};
