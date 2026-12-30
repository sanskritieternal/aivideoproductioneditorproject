/**
 * Which file the effect bake reads for a video clip (audit F-0033). A proxied video plays a small preview copy in the app; an export
 * must never be rendered from it. The original is used when this computer can play it, and otherwise a full-size copy of the part the
 * clip uses is made from it.
 */
import type { MediaItem } from '../types.ts';

/** `offset` is the source time the file starts at. `copy` means the file is temporary and is removed after the bake. */
export type BakeSource = { url: string; offset: number; copy: boolean };

export async function videoSourceForBake(
  media: MediaItem,
  tools: { canPlay: (url: string) => Promise<boolean>; makeCopy: () => Promise<{ url: string; offset: number }> },
): Promise<BakeSource> {
  if (!media.proxyPreview) return { url: media.url, offset: 0, copy: false };
  if (media.sourceUrl && (await tools.canPlay(media.sourceUrl).catch(() => false))) return { url: media.sourceUrl, offset: 0, copy: false };
  return { ...(await tools.makeCopy()), copy: true };
}
