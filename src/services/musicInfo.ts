// What is saved with a generated song (plan 103, IMP-06): who made it, its words and tags, and where its licence is written.
import type { MediaItem } from '../types';

export type MusicInfo = NonNullable<MediaItem['musicInfo']>;

/** Points to the provider's own terms. It never says what the user may do: that depends on their plan, which the app does not know. */
export const musicLicenceNote = (provider: string): string =>
  `Made with ${provider}. ${provider}'s own terms and your plan with them decide if you may use it commercially. Read them before you publish.`;

const words = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** `lyrics` and `tags` come straight from a provider's answer, so anything that is not text is dropped. */
export const buildMusicInfo = (input: { provider: string; model: string; lyrics?: unknown; tags?: unknown }, madeAt = new Date().toISOString()): MusicInfo => {
  const lyrics = words(input.lyrics);
  const tags = (Array.isArray(input.tags) ? input.tags : typeof input.tags === 'string' ? input.tags.split(',') : []).map(words).filter(Boolean);
  return {
    provider: input.provider,
    model: input.model,
    ...(lyrics ? { lyrics } : {}),
    ...(tags.length ? { tags } : {}),
    licenceNote: musicLicenceNote(input.provider),
    madeAt,
  };
};
