import type { MediaItem, TimelineClip } from '../types';

/**
 * "Export to Timeline" names each clip's media `video-shot-<shot number>-<time>`. That is how a later export knows
 * which clips came from an earlier one, so that filming a shot again and exporting again replaces its clip instead of
 * putting every clip on the Timeline a second time.
 */
export const roughCutShotOf = (mediaId: string): number | null => {
  const match = /^video-shot-(\d+)-/.exec(mediaId);
  return match ? Number(match[1]) : null;
};

/** The fixed id of the shot, which stays when shots are renumbered (audit F-0272). Exports of older versions have none. */
const roughCutIdOf = (mediaId: string): string | null => /^video-shot-\d+-\d+~(.+)$/.exec(mediaId)?.[1] ?? null;

/** The clip of each shot that an earlier export put on the Timeline (the first one, if an earlier bug left two). */
export const earlierRoughCutClips = (clips: readonly TimelineClip[]): Map<number, TimelineClip> => {
  const found = new Map<number, TimelineClip>();
  for (const clip of [...clips].sort((a, b) => a.start - b.start)) {
    const shot = roughCutShotOf(clip.mediaId);
    if (shot !== null && !found.has(shot)) found.set(shot, clip);
  }
  return found;
};

const EPS = 0.05;

export type RoughCutReplacement = {
  clips: TimelineClip[];
  mediaItems: MediaItem[];
  /** Shots whose clip was swapped for the new one. */
  replaced: number[];
  /** Shots that had no clip on the Timeline and were added after the last clip of their track. */
  added: number[];
};

/**
 * Puts the new clips on the Timeline: a shot that already has a clip from an earlier export gets the new media in the
 * same place (the clips after it move if the new one is longer or shorter, and a text card that covers the shot
 * follows it); a shot with no clip is added after the last clip of the track. Everything else stays as it was.
 */
export const replaceRoughCutClips = (
  clips: readonly TimelineClip[],
  mediaItems: readonly MediaItem[],
  newMedia: readonly MediaItem[],
): RoughCutReplacement => {
  const earlier = earlierRoughCutClips(clips);
  const byId = new Map<string, TimelineClip>();
  for (const entry of [...clips].sort((a, b) => a.start - b.start)) {
    const id = roughCutIdOf(entry.mediaId);
    if (id && !byId.has(id)) byId.set(id, entry);
  }
  const taken = new Set<string>();
  const swaps: Array<{ clip: TimelineClip; media: MediaItem; delta: number; shot: number }> = [];
  const appended: Array<{ media: MediaItem; shot: number }> = [];
  for (const media of newMedia) {
    const shot = roughCutShotOf(media.id);
    const id = roughCutIdOf(media.id);
    // By the shot's fixed id first; the number only when one of the two clips carries no id.
    const numbered = shot === null ? undefined : earlier.get(shot);
    const found = (id ? byId.get(id) : undefined) ?? (numbered && (!id || !roughCutIdOf(numbered.mediaId)) ? numbered : undefined);
    const clip = found && !taken.has(found.id) ? found : undefined;
    if (clip) taken.add(clip.id);
    if (clip && shot !== null) {
      const duration = Math.max(0.1, media.duration || clip.duration);
      swaps.push({ clip, media, delta: duration - (clip.end - clip.start), shot });
    } else {
      appended.push({ media, shot: shot ?? -1 });
    }
  }
  const swapById = new Map(swaps.map((swap) => [swap.clip.id, swap]));
  // How far a clip moves: the sum of the changes made to clips that ended before it started.
  const shiftFor = (start: number) => swaps.reduce((sum, swap) => (swap.clip.end <= start + EPS ? sum + swap.delta : sum), 0);

  const next: TimelineClip[] = clips.map((clip) => {
    const swap = swapById.get(clip.id);
    if (swap) {
      const duration = clip.end - clip.start + swap.delta;
      const start = clip.start + shiftFor(clip.start);
      return { ...clip, mediaId: swap.media.id, start, end: start + duration, duration, sourceIn: 0, sourceOut: duration };
    }
    // A card (or any clip) that covers exactly one replaced clip follows its length.
    const covered = swaps.find((entry) => entry.clip.id !== clip.id && clip.trackId !== entry.clip.trackId && Math.abs(clip.start - entry.clip.start) < EPS && Math.abs(clip.end - entry.clip.end) < EPS);
    const shift = shiftFor(clip.start);
    if (covered) {
      const duration = clip.end - clip.start + covered.delta;
      return { ...clip, start: clip.start + shift, end: clip.start + shift + duration, duration, sourceOut: clip.sourceOut !== undefined ? duration : clip.sourceOut };
    }
    return shift === 0 ? clip : { ...clip, start: clip.start + shift, end: clip.end + shift };
  });

  // Shots with no clip yet go after the last clip of the track the earlier clips are on.
  const trackId = swaps[0]?.clip.trackId ?? earlier.values().next().value?.trackId;
  if (appended.length && trackId) {
    let cursor = next.filter((clip) => clip.trackId === trackId).reduce((end, clip) => Math.max(end, clip.end), 0);
    // In the order they were given, which is the film's order (audit F-0267).
    for (const { media, shot } of appended) {
      const duration = Math.max(0.1, media.duration || 5);
      next.push({ id: `rough-cut-${shot}-${media.id}`, mediaId: media.id, trackId, start: cursor, end: cursor + duration, duration, speed: 1, sourceIn: 0, sourceOut: duration, effect: null });
      cursor += duration;
    }
  }

  const stillUsed = new Set(next.map((clip) => clip.mediaId));
  const replacedIds = new Set(swaps.map((swap) => swap.clip.mediaId));
  const kept = mediaItems.filter((item) => !replacedIds.has(item.id) || stillUsed.has(item.id));
  return {
    clips: next,
    mediaItems: [...kept, ...newMedia],
    replaced: swaps.map((swap) => swap.shot).sort((a, b) => a - b),
    added: appended.map((entry) => entry.shot).filter((shot) => shot >= 0).sort((a, b) => a - b),
  };
};
