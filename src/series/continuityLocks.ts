/**
 * Continuity locks (plan 103, ADD-05): fixed words for clothes, hair, props and places that go into every picture and video prompt of an episode
 * unchanged. They are added after all rewriting for a model is done, because that rewriting changes words. Pure.
 */
import type { ShotPrompt, StoryBible } from '../types';
import { looksInEpisode } from './series.ts';
import { hasName, matchName } from './textMatch.ts';
import { LOCK_PARTS, type CastKind, type CastMember, type LockPart, type LockPhrases, type ProjectLock, type SeriesEpisode, type SeriesEpisodeLink } from './types.ts';

const LEAD = 'Fixed details, keep unchanged: ';
const END = ' End of fixed details.';
const BLOCK = /\s*Fixed details, keep unchanged: [\s\S]*? End of fixed details\./g;

export const castRefId = (castId: string): string => `series-${castId}`;
export const lookOutfitId = (lookId: string): string => `series-${lookId}`;
/** The words of a lock exactly as the user wrote them, without the spaces around them. */
export const phrasesOf = (lock: LockPhrases): string[] => LOCK_PARTS.map((part) => lock[part]?.trim() || '').filter(Boolean);

/** The locks of an episode: each member with the look it has there, from the scene it has it. */
export const episodeLocks = (cast: CastMember[], episode: SeriesEpisode): ProjectLock[] => cast.flatMap((member) => looksInEpisode(member, episode).map(({ look, fromScene }) => ({
  id: look.id, kind: member.kind, name: member.name, state: look.name, refId: castRefId(member.id),
  ...(member.kind === 'character' ? { outfitId: lookOutfitId(look.id) } : {}), fromScene,
  ...Object.fromEntries(LOCK_PARTS.filter((part) => look[part]?.trim()).map((part) => [part, look[part]])),
})));

const LISTED: Record<CastKind, (shot: ShotPrompt) => string[]> = {
  character: (shot) => shot.characters ?? [],
  place: (shot) => (shot.environment ? [shot.environment] : []),
  prop: (shot) => shot.products ?? [],
};
const shotText = (shot: ShotPrompt): string => [shot.description, shot.prompt, shot.motionPrompt].filter(Boolean).join('\n').replace(BLOCK, '');
const byRef = (locks: ProjectLock[]): Map<string, ProjectLock[]> => {
  const map = new Map<string, ProjectLock[]>();
  for (const lock of locks) map.set(lock.refId, [...(map.get(lock.refId) ?? []), lock]);
  return map;
};
/** The look planned for this scene. A shot without a scene number counts as scene 1. */
const plannedLook = (looks: ProjectLock[], shot: ShotPrompt): ProjectLock => {
  const scene = shot.sceneNumber ?? 1;
  return [...looks].sort((a, b) => a.fromScene - b.fromScene).filter((look) => look.fromScene <= scene).pop() ?? looks[0];
};

export type ShotLock = { lock: ProjectLock; listed: boolean; /** The outfit chosen on the shot is not the look planned for the episode. */ otherLook: boolean; /** The chosen outfit is not one of the series, so its clothes are used. */ ownClothes: boolean };

/**
 * The locks one shot needs. A name in the shot's list decides; the shot's text counts only for a kind that has no list, as everywhere in Project
 * work. An outfit chosen on the shot wins over the plan.
 */
export const locksForShot = (shot: ShotPrompt, link: Pick<SeriesEpisodeLink, 'locks'> | undefined): ShotLock[] => {
  if (!link?.locks?.length) return [];
  const text = shotText(shot);
  const found: ShotLock[] = [];
  const groups = [...byRef(link.locks).entries()].map(([refId, looks]) => ({ refId, looks, name: looks[0].name, kind: looks[0].kind }));
  for (const group of groups) {
    const names = LISTED[group.kind](shot);
    const same = groups.filter((entry) => entry.kind === group.kind);
    const listed = names.some((name) => matchName(name, same) === group);
    if (!listed && (names.length || !hasName(text, group.name))) continue;
    const planned = plannedLook(group.looks, shot);
    const outfit = shot.outfitSelections?.[group.refId];
    const chosen = outfit ? group.looks.find((look) => look.outfitId === outfit) : undefined;
    found.push({ lock: chosen ?? planned, listed, otherLook: Boolean(chosen && chosen.id !== planned.id), ownClothes: Boolean(outfit && !chosen) });
  }
  return found;
};

export const withoutSeriesLocks = (prompt: string): string => String(prompt || '').replace(BLOCK, '');

const blockFor = (shot: ShotPrompt, link: SeriesEpisodeLink | undefined): string => {
  const lines = locksForShot(shot, link).map(({ lock, ownClothes }) => {
    const phrases = phrasesOf(ownClothes ? { ...lock, clothes: undefined } : lock);
    return phrases.length ? `${lock.name} (${lock.state}): ${phrases.join('; ')}` : '';
  }).filter(Boolean);
  return lines.length ? `${LEAD}${lines.join('. ')}.${END}` : '';
};

/**
 * The prompt with the fixed words of the shot. A project that is not an episode of a series gets its prompt back as it was. It can run again on
 * its own result. Midjourney parameters stay at the end.
 */
export const withSeriesLocks = (prompt: string, shot: ShotPrompt, bible: Pick<StoryBible, 'seriesEpisode'>): string => {
  if (!bible.seriesEpisode || !String(prompt || '').trim()) return prompt;
  const text = withoutSeriesLocks(prompt);
  const block = blockFor(shot, bible.seriesEpisode);
  if (!block) return text;
  const flags = text.search(/\s--[a-z]/i);
  return flags < 0 ? `${text.trimEnd()} ${block}` : `${text.slice(0, flags).trimEnd()} ${block}${text.slice(flags)}`;
};

export type LockProblem = {
  shot: number;
  name: string;
  kind: CastKind;
  what: 'not-listed' | 'no-words' | 'burst' | 'other-look' | 'own-clothes';
  text: string;
};

const PART_NAME: Record<LockPart, string> = { clothes: 'clothes', hair: 'hair', props: 'props', place: 'look' };
const NEEDED: Record<CastKind, LockPart[]> = { character: ['clothes', 'hair'], place: ['place'], prop: ['place'] };

/** The "missing lock" check over the shots of an episode. */
export const checkLocks = (shots: ShotPrompt[], link: SeriesEpisodeLink | undefined): LockProblem[] => {
  if (!link?.locks?.length) return [];
  const problems: LockProblem[] = [];
  const groups = [...byRef(link.locks).values()].map((looks) => looks[0]);
  for (const shot of shots) {
    const used = locksForShot(shot, link);
    const text = shotText(shot);
    for (const lock of groups) {
      if (used.some((entry) => entry.lock.refId === lock.refId) || !hasName(text, lock.name)) continue;
      problems.push({ shot: shot.shot, name: lock.name, kind: lock.kind, what: 'not-listed', text: `Shot ${shot.shot} talks about ${lock.name}, but the shot does not list ${lock.name}, so the fixed words are not sent.` });
    }
    for (const { lock, otherLook, ownClothes } of used) {
      const base = { shot: shot.shot, name: lock.name, kind: lock.kind };
      const empty = NEEDED[lock.kind].filter((part) => !lock[part]?.trim());
      if (empty.length) problems.push({ ...base, what: 'no-words', text: `${lock.name} (${lock.state}) has no fixed words for ${empty.map((part) => PART_NAME[part]).join(' and ')}, so shot ${shot.shot} can look different.` });
      if (otherLook) problems.push({ ...base, what: 'other-look', text: `Shot ${shot.shot} uses the look "${lock.state}" of ${lock.name}. The episode plans another look for this scene.` });
      if (ownClothes) problems.push({ ...base, what: 'own-clothes', text: `Shot ${shot.shot} uses an outfit of ${lock.name} that is not from the series, so the fixed clothes are not sent.` });
      const burst = shot.burstFrame?.prompt?.trim();
      if (burst && phrasesOf(lock).some((phrase) => !burst.includes(phrase))) problems.push({ ...base, what: 'burst', text: `The Burst Frame prompt of shot ${shot.shot} is sent as it is written and does not have the fixed words of ${lock.name}.` });
    }
  }
  return problems;
};

/** "Used unchanged in 11 of 11 shots": the shots that need the member, and those whose prompts get the words. */
export const lockUse = (lock: ProjectLock, shots: ShotPrompt[], link: SeriesEpisodeLink): { used: number; needed: number } => {
  const problems = checkLocks(shots, link).filter((problem) => problem.name === lock.name && problem.kind === lock.kind);
  let used = 0;
  let needed = 0;
  for (const shot of shots) {
    const missing = problems.some((problem) => problem.shot === shot.shot && problem.what === 'not-listed');
    const here = locksForShot(shot, link).some((entry) => entry.lock.id === lock.id);
    if (!missing && !here) continue;
    needed += 1;
    if (here && phrasesOf(lock).length && !problems.some((problem) => problem.shot === shot.shot && (problem.what === 'burst' || problem.what === 'own-clothes'))) used += 1;
  }
  return { used, needed };
};

/** "Apply fix": lists the missing name on the shot. */
export const addNameToShot = (shot: ShotPrompt, name: { kind: CastKind; name: string }): ShotPrompt => {
  if (name.kind === 'place') return { ...shot, environment: name.name };
  const key = name.kind === 'character' ? 'characters' : 'products';
  const list = shot[key] ?? [];
  return list.some((entry) => entry === name.name) ? shot : { ...shot, [key]: [...list, name.name] };
};

