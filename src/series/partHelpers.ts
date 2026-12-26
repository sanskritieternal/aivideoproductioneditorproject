/** Small pure helpers of the parts strip (plan 108, stage 4). */
import { parseParts, sceneStarts } from './parts.ts';
import type { SeriesEpisode } from './types.ts';

/** Where a new marker can go: the end of the script, or in front of a scene heading. */
export const markerSpots = (script: string): Array<{ label: string; offset: number }> => [
  ...sceneStarts(script).map((offset, index) => ({ label: `Before scene ${index + 1}`, offset })),
  { label: 'At the end', offset: String(script ?? '').length },
];

/** The text of one part, all its pieces, for "Show only this part". Empty when the part is not in the script. */
export const partText = (episode: Pick<SeriesEpisode, 'script'>, id: string): string => {
  const part = parseParts(episode.script).find((entry) => entry.id === id);
  if (!part) return '';
  return part.ranges.filter((range) => range.movedTo === undefined).map((range) => episode.script.slice(range.bodyFrom, range.to).replace(/\s+$/, '')).join('\n\n');
};
