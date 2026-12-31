// Which shot of the project each shot of an imported script package is (audit F-0098). A shot number is only its place in the film: once a
// scene is removed, added or moved, the same number names another shot, so a picture, clip or recording must follow what the shot says (its
// scene heading and spoken line, or its picture prompt), not its number. A package without scene headings is an old or hand-written one and
// is still merged by number. Plain functions only (they run under node's test runner).

import type { ShotPrompt } from '../types';
import { mediaKeyOf, spokenLineHash, type ShotTracking } from './shotIdentity.ts';

export type IncomingShot = Record<string, unknown>;

export type ShotImportPlan = {
  /** The project's shots, renumbered so that merging by number puts each package shot on the shot it is; in number order. */
  shots: ShotPrompt[];
  /** The project shot each package shot number is merged with. A number that is not here makes a new shot. */
  matches: Map<number, ShotPrompt>;
  /** Project shots the package does not have, as they were, with the number each of them has in `shots`. */
  gone: Array<{ shot: ShotPrompt; number: number }>;
};

export type ShotMediaKind = 'picture' | 'clip' | 'recording';

/** What of a shot would be lost with it: its pictures, clips and recordings. */
export const shotMediaKinds = (shot: ShotPrompt): ShotMediaKind[] => {
  const has = (...values: unknown[]) => values.some((value) => (Array.isArray(value) ? value.length > 0 : Boolean(value)));
  const kinds: ShotMediaKind[] = [];
  if (has(shot.imageUrl, shot.imageVersions, shot.sketchUrl, shot.startFrameUrl, shot.endFrameUrl)) kinds.push('picture');
  if (has(shot.videoUrl, shot.videoVersions, shot.archivedVideoVersions)) kinds.push('clip');
  if (has(shot.voiceoverUrl, shot.voiceoverVersions, shot.archivedVoiceoverVersions)) kinds.push('recording');
  return kinds;
};

const norm = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().toLowerCase() : '');

/** A short line ("No.") is said in many places, so alone it does not say which shot this is. */
const DISTINCT_LINE_WORDS = 3;

const matchShots = (existing: ShotPrompt[], incoming: Map<number, IncomingShot>): Map<number, ShotPrompt> => {
  const matches = new Map<number, ShotPrompt>();
  const taken = new Set<ShotPrompt>();
  const claim = (number: number, shot: ShotPrompt) => {
    if (matches.has(number) || taken.has(shot)) return;
    matches.set(number, shot);
    taken.add(shot);
  };
  const entries = [...incoming];
  const byNumber = new Map(existing.map((shot) => [shot.shot, shot]));
  // A package in which no shot names its scene is matched by number only.
  if (!entries.some(([, input]) => norm(input.sceneSlugline))) {
    for (const [number] of entries) { const shot = byNumber.get(number); if (shot) claim(number, shot); }
    return matches;
  }

  // 1. The same spoken line or the same picture prompt: the best pairs first, the nearest of equal ones.
  const pairs: Array<{ number: number; shot: ShotPrompt; score: number; position: number; distance: number }> = [];
  for (const [number, input] of entries) {
    for (const shot of existing) {
      const line = norm(input.voiceoverText);
      const sameLine = line !== '' && line === norm(shot.voiceoverText);
      const samePrompt = norm(input.prompt) !== '' && norm(input.prompt) === norm(shot.prompt);
      const sameScene = norm(input.sceneSlugline) !== '' && norm(input.sceneSlugline) === norm(shot.sceneSlugline);
      if (!samePrompt && !(sameLine && (sameScene || line.split(' ').length >= DISTINCT_LINE_WORDS))) continue;
      pairs.push({
        number, shot,
        score: (sameLine ? 4 : 0) + (samePrompt ? 4 : 0) + (sameScene ? 2 : 0),
        position: Math.abs(Number(input.sceneShotNumber ?? 0) - Number(shot.sceneShotNumber ?? 0)),
        distance: Math.abs(number - shot.shot),
      });
    }
  }
  pairs.sort((a, b) => b.score - a.score || a.position - b.position || a.distance - b.distance || a.number - b.number);
  for (const pair of pairs) claim(pair.number, pair.shot);

  // 2. Rewritten where it stood: the same scene heading and the same place in the scene.
  for (const [number, input] of entries) {
    if (matches.has(number) || !norm(input.sceneSlugline) || input.sceneShotNumber === undefined) continue;
    const [nearest] = existing
      .filter((shot) => !taken.has(shot) && norm(shot.sceneSlugline) === norm(input.sceneSlugline) && shot.sceneShotNumber === input.sceneShotNumber)
      .sort((a, b) => Math.abs(a.shot - number) - Math.abs(b.shot - number));
    if (nearest) claim(number, nearest);
  }

  // 3. The number, only where nothing better is known: a shot with no scene heading on either side, or one that holds no media to misplace.
  for (const [number, input] of entries) {
    const shot = byNumber.get(number);
    if (shot && (!norm(input.sceneSlugline) || !norm(shot.sceneSlugline) || shotMediaKinds(shot).length === 0)) claim(number, shot);
  }
  return matches;
};

/** Notes on a shot's recording that it was made for another line, so it shows as out of date and the narrator records it again. */
const markOldRecording = (shot: ShotPrompt, input: IncomingShot): ShotPrompt => {
  const line = norm(input.voiceoverText);
  if (!shot.voiceoverUrl || !line || line === norm(shot.voiceoverText)) return shot;
  const tracking = (shot.mediaBaseline ?? {}) as ShotTracking;
  const media = mediaKeyOf(shot.voiceoverUrl);
  // Already marked for this recording: the line it was made for stays the one first noted.
  if (tracking.voice?.media === media) return shot;
  return { ...shot, mediaBaseline: { ...tracking, voice: { hash: spokenLineHash(shot.voiceoverText), media } } };
};

export const planShotImport = (existing: ShotPrompt[], inputs: IncomingShot[]): ShotImportPlan => {
  const incoming = new Map<number, IncomingShot>();
  for (const input of inputs) if (typeof input.shot === 'number') incoming.set(input.shot, input);
  const matches = matchShots(existing, incoming);
  const numberOf = new Map<ShotPrompt, number>([...matches].map(([number, shot]) => [shot, number]));

  // Shots the package does not have keep their number when it is free, and go after the last shot when it is not.
  const used = new Set<number>(incoming.keys());
  let last = Math.max(0, ...existing.map((shot) => shot.shot), ...incoming.keys());
  const gone: ShotImportPlan['gone'] = [];
  for (const shot of existing) {
    if (numberOf.has(shot)) continue;
    const number = used.has(shot.shot) ? (last += 1) : shot.shot;
    used.add(number);
    numberOf.set(shot, number);
    gone.push({ shot, number });
  }

  const renumbered = new Map<number, number>();
  for (const [shot, number] of numberOf) if (shot.shot !== number) renumbered.set(shot.shot, number);
  const shots = existing.map((shot) => {
    const number = numberOf.get(shot)!;
    const input = incoming.get(number);
    let next = matches.get(number) === shot && input ? markOldRecording(shot, input) : shot;
    if (next.shot !== number) next = { ...next, shot: number };
    // Multi-frame shots name other shots by number.
    if (next.multiFrameShotNumbers?.some((other) => other !== null && renumbered.has(other))) {
      next = { ...next, multiFrameShotNumbers: next.multiFrameShotNumbers.map((other) => (other === null ? null : renumbered.get(other) ?? other)) };
    }
    return next;
  }).sort((a, b) => a.shot - b.shot);
  return { shots, matches, gone };
};
