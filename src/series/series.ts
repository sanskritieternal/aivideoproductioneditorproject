/** Making and changing a series. Every function gives a new series and leaves the old one as it was. Pure. */
import type { ReferenceItem, StoryBible } from '../types';
import { hasText, pageParts, partsToScript } from '../workspaces/microdramaScript.ts';
import { fillProfile, profileOf } from './castProfile.ts';
import { plainName } from './textMatch.ts';
import { emptyWorldbook } from './worldbook.ts';
import type { CastMember, EpisodeLook, Series, SeriesEpisode, SeriesLook, SeriesSeason } from './types.ts';

export const newId = (prefix: string): string => {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return `${prefix}-${c?.randomUUID ? c.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
};

export const newEpisode = (over: Partial<SeriesEpisode> = {}): SeriesEpisode => ({
  id: newId('ep'), title: '', goal: '', hook: '', turn: '', payoff: '', cliffhanger: '', openSecrets: [], source: '', script: '', looks: [], sends: [], ...over,
});
export const newSeason = (number: number, episodes: SeriesEpisode[] = []): SeriesSeason => ({ id: newId('season'), title: `Season ${number}`, goal: '', episodes });
export const newLook = (name: string): SeriesLook => ({ id: newId('look'), name });
export const newMember = (kind: CastMember['kind'], name: string): CastMember => ({ id: newId('cast'), kind, name, description: '', looks: [newLook(kind === 'character' ? 'Everyday' : kind === 'place' ? 'By day' : 'Normal')] });

export const newSeries = (title: string, over: Partial<Series> = {}, now: string = new Date().toISOString()): Series => {
  const made: Series = {
    id: newId('series'), version: 2, title: title.trim() || 'New series', genreId: '', language: 'hi', episodeSeconds: 90, idea: '', world: '', worldbook: emptyWorldbook(), scriptMode: 'plain-blueprint',
    cast: [], seasons: [newSeason(1)], createdAt: now, updatedAt: now, ...over,
  };
  // The old text field and the notes of the world book are one text.
  const notes = made.worldbook.notes || made.world || '';
  return { ...made, world: notes, worldbook: { ...made.worldbook, notes } };
};

export const findSeason = (series: Series, seasonId: string): SeriesSeason | undefined => series.seasons.find((season) => season.id === seasonId);
export const findEpisode = (series: Series, episodeId: string): { season: SeriesSeason; episode: SeriesEpisode; number: number } | null => {
  let number = 0;
  for (const season of series.seasons) for (const episode of season.episodes) {
    number += 1;
    if (episode.id === episodeId) return { season, episode, number };
  }
  return null;
};

export const changeSeason = (series: Series, seasonId: string, change: (season: SeriesSeason) => SeriesSeason): Series => ({ ...series, seasons: series.seasons.map((season) => (season.id === seasonId ? change(season) : season)) });
export const changeEpisode = (series: Series, episodeId: string, change: Partial<SeriesEpisode> | ((episode: SeriesEpisode) => SeriesEpisode)): Series => ({
  ...series,
  seasons: series.seasons.map((season) => (season.episodes.some((episode) => episode.id === episodeId)
    ? { ...season, episodes: season.episodes.map((episode) => (episode.id === episodeId ? (typeof change === 'function' ? change(episode) : { ...episode, ...change }) : episode)) }
    : season)),
});
export const changeMember = (series: Series, castId: string, change: Partial<CastMember>): Series => ({ ...series, cast: series.cast.map((member) => (member.id === castId ? { ...member, ...change } : member)) });
export const removeMember = (series: Series, castId: string): Series => ({
  ...series,
  cast: series.cast.filter((member) => member.id !== castId),
  seasons: series.seasons.map((season) => ({ ...season, episodes: season.episodes.map((episode) => ({ ...episode, looks: episode.looks.filter((look) => look.castId !== castId) })) })),
});

/** The looks of one member in one episode, first scene first. Without a choice it is the first look. */
export const looksInEpisode = (member: CastMember, episode: SeriesEpisode): Array<{ look: SeriesLook; fromScene: number }> => {
  const chosen = episode.looks
    .filter((entry) => entry.castId === member.id)
    .map((entry) => ({ look: member.looks.find((look) => look.id === entry.lookId), fromScene: Math.max(1, entry.fromScene ?? 1) }))
    .filter((entry): entry is { look: SeriesLook; fromScene: number } => Boolean(entry.look))
    .sort((a, b) => a.fromScene - b.fromScene);
  if (member.looks[0] && (!chosen.length || chosen[0].fromScene > 1)) chosen.unshift({ look: member.looks[0], fromScene: 1 });
  return chosen;
};

/** Sets the look from a scene on; one look for each scene number. */
export const setEpisodeLook = (episode: SeriesEpisode, next: EpisodeLook): SeriesEpisode => ({
  ...episode,
  looks: [...episode.looks.filter((entry) => !(entry.castId === next.castId && (entry.fromScene ?? 1) === (next.fromScene ?? 1))), next],
});

export type EpisodeState = 'Finished' | 'Final' | '480p draft' | 'Script' | 'Planned';
export const episodeState = (episode: SeriesEpisode): EpisodeState => {
  if (episode.finished) return 'Finished';
  const last = episode.sends[episode.sends.length - 1];
  if (last) return last.stage === 'final' ? 'Final' : '480p draft';
  return episode.script.trim() ? 'Script' : 'Planned';
};

const VOICE_KEYS = ['voiceType', 'voiceNotes', 'speechStyle', 'elevenLabsVoiceId', 'elevenLabsModelId', 'voiceProfile'] as const;
const KIND_OF: Partial<Record<ReferenceItem['type'], CastMember['kind']>> = { character: 'character', environment: 'place', prop: 'prop', product: 'prop' };

/**
 * Takes the cast of the open project into the series. A member the series already has keeps everything it has; only empty fields are filled,
 * so a face that other episodes use is never replaced here.
 */
export const takeCast = (series: Series, references: ReferenceItem[], pictures: Record<string, Pick<NonNullable<CastMember['profile']>, 'characterSheetUrl' | 'turnaroundUrls' | 'multiAngleUrls'>> = {}): { series: Series; added: number; filled: number } => {
  let added = 0;
  let filled = 0;
  const cast = [...series.cast];
  for (const reference of references) {
    const kind = KIND_OF[reference.type];
    const name = reference.name?.trim();
    if (!kind || !name) continue;
    const voice = Object.fromEntries(VOICE_KEYS.filter((key) => reference[key]).map((key) => [key, reference[key]])) as CastMember['voice'];
    const looks: SeriesLook[] = (reference.outfits ?? []).filter((outfit) => outfit.name?.trim()).map((outfit) => ({ ...newLook(outfit.name.trim()), clothes: outfit.prompt?.trim() || undefined }));
    const profile = profileOf(reference, pictures[reference.id]);
    const found = cast.findIndex((member) => member.kind === kind && plainName(member.name) === plainName(name));
    if (found < 0) {
      const base = newMember(kind, name);
      cast.push({ ...base, description: reference.description || '', imageUrl: reference.imageUrl || undefined, imagePrompt: reference.prompt || undefined, voice: voice && Object.keys(voice).length ? voice : undefined, profile: Object.keys(profile).length ? profile : undefined, looks: looks.length ? looks : base.looks });
      added += 1;
      continue;
    }
    const old = cast[found];
    const next: CastMember = {
      ...old,
      description: old.description || reference.description || '',
      imageUrl: old.imageUrl || reference.imageUrl || undefined,
      imagePrompt: old.imagePrompt || reference.prompt || undefined,
      voice: old.voice ?? (voice && Object.keys(voice).length ? voice : undefined),
      profile: Object.keys(fillProfile(old.profile, profile)).length ? fillProfile(old.profile, profile) : undefined,
      looks: [...old.looks, ...looks.filter((look) => !old.looks.some((known) => plainName(known.name) === plainName(look.name)))],
    };
    if (JSON.stringify(next) !== JSON.stringify(old)) { cast[found] = next; filled += 1; }
  }
  return { series: { ...series, cast }, added, filled };
};

/** A series from the text on the Microdrama page. The project keeps its text; the series gets a copy as episode 1. */
export const seriesFromProject = (bible: StoryBible, references: ReferenceItem[]): Series => {
  const parts = pageParts(bible);
  const script = hasText(parts) ? partsToScript(parts) : bible.script || '';
  const made = newSeries(bible.title?.trim() || 'New series', {
    language: bible.projectLanguage || 'hi', idea: bible.logline || '', style: bible.selectedStyle || undefined,
    seasons: [newSeason(1, [newEpisode({ title: 'Episode 1', script })])],
  });
  return takeCast(made, references).series;
};
