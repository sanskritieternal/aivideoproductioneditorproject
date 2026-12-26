/** The name a Blueprint gets in the Auteur script library: "<Series> S01E08". */
import { findEpisode } from './series.ts';
import type { Series } from './types.ts';

export const blueprintName = (series: Series, episodeId: string): string => {
  const found = findEpisode(series, episodeId);
  if (!found) return series.title;
  const seasonNumber = series.seasons.findIndex((season) => season.id === found.season.id) + 1;
  const inSeason = found.season.episodes.findIndex((episode) => episode.id === episodeId) + 1;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${series.title} S${pad(seasonNumber)}E${pad(inSeason)}`.trim();
};
