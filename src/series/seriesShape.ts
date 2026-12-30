/** The picture format of a series (or one of its episodes) and the words that go with it (audit F-0073). A series with none set is vertical. Pure. */
import { resolveSetup } from './setupMap.ts';
import type { Series, SeriesEpisode } from './types.ts';

export const shapeOf = (format: string | undefined): { format: string; vertical: boolean; words: string; kind: string } => {
  const value = format || '9:16';
  const vertical = value === '9:16';
  return { format: value, vertical, words: vertical ? 'Vertical 9:16' : `Picture format ${value}`, kind: vertical ? 'micro drama' : 'drama series' };
};

export const seriesShape = (series: Pick<Series, 'setup'>, episode?: Pick<SeriesEpisode, 'setupOverride'>) => shapeOf(resolveSetup(series, episode).format);
