/**
 * Recap, intro, episode and end card in one strip (plan 108, stage 10). Pure.
 * The app has no "final cut" object: the cut is the project's `timelineClips` (`TimelineClip`, see src/types.ts). `applyPackaging` works on any
 * clip list with the fields below, so the real list can be passed as it is. The caller (the final-cut / export step of a project that has
 * `bible.seriesEpisode`) must call it once after the cut is made and write the result back to `timelineClips`.
 */
import { findEpisode } from './series.ts';
import type { Series, SeriesEpisode } from './types.ts';

export type PackagingKind = 'recap' | 'intro' | 'episode' | 'endcard';
export type PackagingItem = { kind: PackagingKind; seconds: number; url?: string; name?: string };
export type PackagingPlan = {
  /** false when the series packaging is "manual": the strip is shown, but the app adds nothing. */
  automatic: boolean;
  items: PackagingItem[];
  totalSeconds: number;
};

export const DEFAULT_INTRO_SECONDS = 5;
export const DEFAULT_ENDCARD_SECONDS = 5;

const round = (value: number) => Math.round(value * 100) / 100;

/** The strip of one episode: recap (when the episode has one and is not the first), intro, the episode, end card. */
export const packagingPlan = (series: Series, episode: SeriesEpisode, opts: { episodeSeconds?: number } = {}): PackagingPlan => {
  const pack = series.packaging ?? {};
  const found = findEpisode(series, episode.id);
  const items: PackagingItem[] = [];
  const recapSeconds = episode.recap?.text.trim() ? Math.min(20, round(episode.recap.text.trim().split(/\s+/).length / 2.6)) : 0;
  if (recapSeconds > 0 && (found?.number ?? 2) > 1) items.push({ kind: 'recap', seconds: recapSeconds });
  if (pack.introUrl) items.push({ kind: 'intro', seconds: Math.max(0.5, pack.introSeconds ?? DEFAULT_INTRO_SECONDS), url: pack.introUrl, name: pack.introName });
  items.push({ kind: 'episode', seconds: Math.max(0, opts.episodeSeconds ?? series.episodeSeconds) });
  if (pack.endCardUrl) items.push({ kind: 'endcard', seconds: Math.max(0.5, pack.endCardSeconds ?? DEFAULT_ENDCARD_SECONDS), url: pack.endCardUrl, name: pack.endCardName });
  return { automatic: pack.mode !== 'manual', items, totalSeconds: round(items.reduce((sum, item) => sum + item.seconds, 0)) };
};

// ---- the cut -------------------------------------------------------------------------------------------------------------------

/** What `applyPackaging` needs of a clip. The app's `TimelineClip` has all of these. */
export type PackClip = { id: string; trackId: string; start: number; end: number; duration: number; mediaId?: string };
export const PACK_PREFIX = 'series-pack:';
export const packId = (kind: PackagingKind): string => `${PACK_PREFIX}${kind}`;
export const isPackClip = (clip: { id: string }): boolean => clip.id.startsWith(PACK_PREFIX);

export type PackMedia = { url?: string; name?: string; mediaId?: string };
/** Makes a clip for an intro or end card. The caller imports the media and returns what the clip needs, for example `{ mediaId }` of the media item. */
export type MakePackClip<T extends PackClip> = (item: PackagingItem, base: PackClip) => T;

/**
 * Adds the recap, intro and end card to a cut. Run twice (or after a re-cut that kept them) it gives the same list: clips with the id
 * `series-pack:<kind>` are the ones this function made. The recap clips are NOT made here (their pictures come from other projects); a
 * recap only keeps room: pass its clips in `recapClips` when they exist.
 * Returns a new list; `clips` is not changed. With a manual plan nothing is added.
 */
export const applyPackaging = <T extends PackClip>(clips: T[], plan: PackagingPlan, make: MakePackClip<T>, opts: { recapClips?: T[]; trackId?: string } = {}): T[] => {
  if (!plan.automatic) return clips.slice();
  const trackId = opts.trackId ?? clips.find((clip) => !isPackClip(clip))?.trackId ?? 'video-1';
  const old = clips.filter(isPackClip);
  // Take the old packaging off: head clips shifted the rest, so shift it back.
  const headOld = old.filter((clip) => clip.id !== packId('endcard'));
  const headSeconds = headOld.reduce((sum, clip) => sum + clip.duration, 0);
  const body = clips.filter((clip) => !isPackClip(clip)).map((clip) => (headSeconds ? { ...clip, start: round(clip.start - headSeconds), end: round(clip.end - headSeconds) } : clip));
  const bodyEnd = body.reduce((max, clip) => Math.max(max, clip.end), 0);

  const head = plan.items.filter((item) => item.kind === 'recap' || item.kind === 'intro');
  const tail = plan.items.find((item) => item.kind === 'endcard');
  const made: T[] = [];
  let at = 0;
  for (const item of head) {
    if (item.kind === 'recap') {
      const recap = opts.recapClips ?? [];
      if (!recap.length) continue;
      for (const clip of recap) { made.push({ ...clip, id: `${packId('recap')}:${made.length}`, trackId, start: round(at), end: round(at + clip.duration) }); at += clip.duration; }
      continue;
    }
    const base: PackClip = { id: packId(item.kind), trackId, start: round(at), end: round(at + item.seconds), duration: item.seconds };
    made.push({ ...make(item, base), ...base });
    at += item.seconds;
  }
  const shifted = body.map((clip) => (at ? { ...clip, start: round(clip.start + at), end: round(clip.end + at) } : clip));
  const out: T[] = [...made, ...shifted];
  if (tail) {
    const start = round(bodyEnd + at);
    const base: PackClip = { id: packId('endcard'), trackId, start, end: round(start + tail.seconds), duration: tail.seconds };
    out.push({ ...make(tail, base), ...base });
  }
  return out;
};
