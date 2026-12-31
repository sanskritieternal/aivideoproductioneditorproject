/**
 * The cast as one episode sees it: the time-skip stage that holds there (age, description, looks, picture) and the looks carried from the
 * episodes before. The project, its locks, the script question and the review all read this, so they cannot disagree (audit F-0077, F-0078). Pure.
 */
import { findEpisode } from './series.ts';
import { startLookFor, withCarriedLooks } from './storyState.ts';
import { ageWords, lookWords, positionOf } from './timeSkips.ts';
import type { CastMember, CastProfile, CastStage, Series, SeriesEpisode } from './types.ts';

const CHILD_WORDS = /\b(child|childhood|kid|minor|teen|teens|teenager|teenage|toddler|preteen|baby|infant|boy|girl|schoolboy|schoolgirl)\b/i;
/** Errs towards yes: a child is only ever drawn clothed. */
const stageIsChild = (stage: CastStage): boolean => {
  const age = String(stage.age ?? '');
  const number = /\d{1,3}/.exec(age);
  return (number ? Number(number[0]) < 18 : false) || CHILD_WORDS.test(`${age} ${stage.descriptionAdd ?? ''}`);
};

const stagedProfile = (member: CastMember, stage: CastStage): CastProfile | undefined => {
  const profile: Record<string, unknown> = { ...(member.profile ?? {}) };
  const age = String(stage.age ?? '').trim();
  if (age) { delete profile.baseAge; if (/^\d{1,3}$/.test(age)) profile.baseAge = Number(age); }
  // The character sheet and the other angles show the person before the time skip.
  if (stage.imageUrl) for (const key of ['characterSheetUrl', 'turnaroundUrls', 'multiAngleUrls']) delete profile[key];
  if (member.kind === 'character' && stageIsChild(stage)) profile.baseReferenceMode = 'outfit';
  return Object.keys(profile).length ? (profile as CastProfile) : undefined;
};

const stagedMember = (series: Series, member: CastMember, episodeId: string): CastMember => {
  const position = positionOf(series, episodeId);
  if (!position) return member;
  const { text, looks, stage } = lookWords(series, member, position);
  if (!stage) return member;
  const added = [ageWords(stage.age), stage.descriptionAdd?.trim() ?? ''].filter(Boolean).join(', ');
  return {
    ...member,
    description: text,
    ...(member.imagePrompt && added ? { imagePrompt: `${member.imagePrompt}, ${added}` } : {}),
    ...(stage.imageUrl ? { imageUrl: stage.imageUrl } : {}),
    // The stage's looks come first, so its first one is the look of the episode. The others stay, because a look the owner chose is kept.
    looks: [...looks, ...member.looks.filter((look) => !looks.includes(look))],
    profile: stagedProfile(member, stage),
  };
};

/** A look carried from an earlier episode. A stage that names its own looks overrules one that is not among them. */
export const carriedLookFor = (series: Series, episodeId: string, castId: string): string | undefined => {
  const lookId = startLookFor(series, episodeId, castId);
  const member = series.cast.find((entry) => entry.id === castId);
  const position = positionOf(series, episodeId);
  if (!lookId || !member || !position) return lookId;
  return lookWords(series, member, position).looks.some((look) => look.id === lookId) ? lookId : undefined;
};

export const castForEpisode = (series: Series, episodeId: string): { cast: CastMember[]; episode: SeriesEpisode } => {
  const episode = findEpisode(series, episodeId)!.episode;
  const own = new Set(episode.looks);
  const looks = withCarriedLooks(series, episodeId).filter((entry) => own.has(entry) || carriedLookFor(series, episodeId, entry.castId) === entry.lookId);
  return { cast: series.cast.map((member) => stagedMember(series, member, episodeId)), episode: { ...episode, looks } };
};
