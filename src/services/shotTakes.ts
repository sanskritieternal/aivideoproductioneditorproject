import type { MediaItem, ShotPrompt } from '../types';

/** The clip becomes the chosen take of the shot; earlier takes stay. The shot remembers what AI changed and who agreed. */
export const withLipSyncTake = (shot: ShotPrompt, item: Pick<MediaItem, 'url' | 'aiChange'>): ShotPrompt => {
  const versions = [...(shot.videoVersions?.length ? shot.videoVersions : shot.videoUrl ? [shot.videoUrl] : [])];
  if (!versions.includes(item.url)) versions.push(item.url);
  return { ...shot, videoUrl: item.url, videoVersions: versions, selectedVideoIndex: versions.indexOf(item.url), ...(item.aiChange ? { aiChange: item.aiChange } : {}) };
};
