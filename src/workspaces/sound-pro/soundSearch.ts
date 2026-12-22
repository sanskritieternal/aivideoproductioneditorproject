import type { MediaItem } from '../../types';

export type SearchableSound = { name?: string; prompt?: string; generatedBy?: string | null; projectName?: string; musicInfo?: MediaItem['musicInfo'] };

/** True when every word of the search is in the sound's name, its description, its maker, its project, or a song's tags and lyrics. */
export const soundMatches = (sound: SearchableSound, search: string): boolean => {
  const wanted = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!wanted.length) return true;
  const text = [sound.name, sound.prompt, sound.generatedBy, sound.projectName, sound.musicInfo?.lyrics, ...(sound.musicInfo?.tags ?? [])]
    .filter(Boolean).join(' ').toLowerCase();
  return wanted.every((word) => text.includes(word));
};
