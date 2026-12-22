/** Makes the items of an approved campaign (plan 103, ADD-09). The app's own calls are passed in, so a test can run it without a provider. */
import type { MediaItem } from '../types';
import type { BrandIdentity } from '../services/brandIdentity.ts';
import { buildItemDesigns, pictureRequest, videoValues, type CampaignItem } from './campaign.ts';

export type CampaignDeps = {
  drawPicture: (request: { prompt: string; aspectRatio: '1:1' | '16:9' | '9:16' | '3:4' }) => Promise<MediaItem>;
  /** Puts a new picture or video in the Media Bin. */
  keep: (item: MediaItem) => void;
  /** Renders the short video; an empty answer means the user cancelled the save window. */
  renderVideo: (values: Record<string, string>, pictureUrl: string, name: string) => Promise<MediaItem | null>;
};
export type CampaignBrand = { name: string; identity?: BrandIdentity; logo?: { url: string } };

/** Makes one item and says what changed. A picture that is paid for is kept even when the next step fails, so a new try does not pay again. */
export const makeCampaignItem = async (item: CampaignItem, brand: CampaignBrand, media: MediaItem[], deps: CampaignDeps, onChange: (patch: Partial<CampaignItem>) => void): Promise<void> => {
  onChange({ error: undefined });
  try {
    let picture = media.find((entry) => entry.id === (item.ownMediaId ?? item.mediaId));
    if (!picture && item.ownMediaId) throw new Error('Your picture is no longer in the Media Bin. Choose another one.');
    if (!picture) {
      picture = await deps.drawPicture(pictureRequest(item, brand.identity));
      deps.keep(picture);
      onChange({ mediaId: picture.id });
    }
    if (item.format === 'video') {
      const video = await deps.renderVideo(videoValues(item, brand.identity), picture.url, item.words.headline);
      if (!video) return;
      deps.keep(video);
      onChange({ videoPath: video.url });
      return;
    }
    onChange({ designs: buildItemDesigns(item, brand, { mediaId: picture.id, url: picture.url }) });
  } catch (error) { onChange({ error: error instanceof Error ? error.message : String(error) }); }
};

/** Runs the items, two pictures at a time and the videos one after another. `stopped` is asked before each item. */
export const runCampaign = async (items: CampaignItem[], make: (item: CampaignItem) => Promise<void>, stopped: () => boolean): Promise<void> => {
  const pictures = items.filter((item) => item.format !== 'video');
  const work = async () => { for (;;) { const item = stopped() ? undefined : pictures.shift(); if (!item) return; await make(item); } };
  await Promise.all([work(), work()]);
  for (const item of items.filter((entry) => entry.format === 'video')) { if (stopped()) return; await make(item); }
};
