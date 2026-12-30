/**
 * The intro and end card on the app's real timeline (plan 108, stage 10). Pure: the App passes the media bin writer in.
 * `packagedClips` works on the real `TimelineClip` type, so the clips this makes are the ones the editor and the export read.
 */
import type { MediaItem, TimelineClip } from '../types';
import { applyPackaging, packagingPlan, type PackagingItem, type PackagingPlan } from './packaging.ts';
import { findEpisode } from './series.ts';
import type { Series } from './types.ts';

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|avif)(\?.*)?$/i;
export const packMediaId = (kind: string): string => `series-pack-media:${kind}`;

/** The media bin item for an intro or end card: a picture when the address ends like a picture, a video otherwise. */
export const packMediaItem = (item: PackagingItem): MediaItem | null => {
  if (!item.url || (item.kind !== 'intro' && item.kind !== 'endcard')) return null;
  const image = IMAGE_EXT.test(item.url);
  return {
    id: packMediaId(item.kind),
    name: item.name || (item.kind === 'intro' ? 'Series intro' : 'Series end card'),
    type: image ? 'image' : 'video',
    url: item.url,
    source: 'upload',
    duration: item.seconds,
  };
};

/** One timeline clip for a packaging item (the id, track and times come from `base`, which `applyPackaging` makes). */
export const packTimelineClip = (item: PackagingItem, base: TimelineClip): TimelineClip => ({
  ...base,
  mediaId: packMediaId(item.kind),
  speed: 1,
  sourceIn: 0,
  sourceOut: item.seconds,
  effect: null,
});

export type PackagedTimeline = { clips: TimelineClip[]; media: MediaItem[]; added: number };

/**
 * The cut with the intro and end card, and the media items those clips need (not in `media` yet). Run on its own result it gives the same
 * list: no clip is made twice. A manual plan, or a plan without an intro and end card, returns the clips unchanged.
 */
export const packagedClips = (clips: TimelineClip[], media: MediaItem[], plan: PackagingPlan, opts: { trackId?: string } = {}): PackagedTimeline => {
  if (!plan.automatic) return { clips, media: [], added: 0 };
  const next = applyPackaging<TimelineClip>(clips, plan, (item, base) => packTimelineClip(item, base as TimelineClip), opts);
  const have = new Set(media.map((entry) => entry.id));
  const wanted = plan.items.map(packMediaItem).filter((item): item is MediaItem => Boolean(item) && !have.has(item!.id));
  return { clips: next, media: wanted, added: next.filter((clip) => clip.id.startsWith('series-pack:')).length };
};

type EpisodeRef = { seriesId?: string; episodeId?: string; episodeSeconds?: number } | null | undefined;
/** Where the series of an episode project is read. Tests give their own. */
export const packSource = { get: async (id: string): Promise<Series | null | undefined> => (await import('./useSeries')).getSeriesStore().get(id) };
export const packKey = (link: EpisodeRef): string => (link?.seriesId && link.episodeId ? `${link.seriesId}|${link.episodeId}` : '');
/** True while the open project is an episode and its series has not been read yet: a video made now would have no intro and no end card. */
export const packPending = (link: EpisodeRef, loadedKey: string): boolean => Boolean(packKey(link)) && packKey(link) !== loadedKey;

/**
 * How long the exported cut is: for an episode project the intro and end card are around the saved timeline, which does not hold them.
 * Every place that makes an export job takes its length from here or from the Export page's own packaged clips (audit F-0080).
 */
export const exportLength = async (link: EpisodeRef, clips: TimelineClip[], media: MediaItem[]): Promise<number> => {
  const end = (list: TimelineClip[]) => list.reduce((max, clip) => Math.max(max, Number(clip.end) || 0), 0);
  if (!packKey(link)) return end(clips);
  const series = await packSource.get(link!.seriesId!).catch(() => null);
  const plan = planForEpisode(series, link!.episodeId, link!.episodeSeconds);
  return end(plan ? packagedClips(clips, media, plan).clips : clips);
};

/** The plan for the project's episode: null when the series or the episode is not there (the project works without the series). */
export const planForEpisode = (series: Series | null | undefined, episodeId: string | undefined, episodeSeconds?: number): PackagingPlan | null => {
  if (!series || !episodeId) return null;
  const found = findEpisode(series, episodeId);
  if (!found) return null;
  return packagingPlan(series, found.episode, { episodeSeconds });
};
