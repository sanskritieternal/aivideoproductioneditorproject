// How much source a clip has to trim into (audit F-0024). A still picture or a title has none of its own: it lasts as long as wanted.
export const STILL_SECONDS = 24 * 60 * 60;

export const sourceSeconds = (media: { type?: string; duration?: number } | undefined, fallback: number): number =>
  (media?.type === 'image' || media?.type === 'text' ? STILL_SECONDS : media?.duration || fallback);

/**
 * The clip cut into one clip per kept part of its source, one after the other from where it started (audit F-0025).
 * The parts are source times, so each clip trims the same media.
 */
export const splitIntoParts = <T extends { id: string; start: number; end: number; speed?: number; sourceIn?: number; sourceOut?: number; duration?: number }>(
  clips: readonly T[], clipId: string, parts: ReadonlyArray<{ startTime: number; endTime: number }>, stamp: number,
): T[] => clips.flatMap((clip) => {
  if (clip.id !== clipId || parts.length === 0) return [clip];
  const speed = Math.max(0.05, clip.speed || 1);
  let at = clip.start;
  return parts.map((part, index) => {
    const length = Math.max(0.05, part.endTime - part.startTime) / speed;
    const piece = { ...clip, id: index === 0 ? clip.id : `${clip.id}-part-${stamp}-${index}`, start: at, end: at + length, sourceIn: part.startTime, sourceOut: part.endTime, duration: part.endTime - part.startTime };
    at += length;
    return piece;
  });
});
