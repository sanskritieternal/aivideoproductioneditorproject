/** The detail of a cast member, the same fields the Concept page keeps for a reference. The series keeps them once; every episode project starts from them. */
import type { ReferenceItem } from '../types';
import type { CastKind, CastMember, CastProfile } from './types.ts';

export type ProfileTextKey = 'backstory' | 'characterGoals' | 'characterArc' | 'personalityNotes' | 'designNotes' | 'gestureNotes' | 'doDontRules' | 'recognitionSignature' | 'consistencyNotes' | 'propStatePrompt' | 'leaveOut' | 'brandingColorNotes' | 'brandingApplicationPrompt' | 'scaleReferenceNote';

export const PROFILE_TEXT: Array<{ id: ProfileTextKey; label: string; hint?: string; kinds: CastKind[]; rows?: number }> = [
  { id: 'recognitionSignature', label: 'What makes them recognisable at a glance', hint: 'Put first among the details of every prompt.', kinds: ['character', 'place', 'prop'] },
  { id: 'backstory', label: 'Backstory', kinds: ['character'], rows: 3 },
  { id: 'characterGoals', label: 'Goals', kinds: ['character'], rows: 2 },
  { id: 'characterArc', label: 'Arc across the story', kinds: ['character'], rows: 2 },
  { id: 'personalityNotes', label: 'Personality', kinds: ['character'], rows: 2 },
  { id: 'gestureNotes', label: 'Gestures and body language', kinds: ['character'], rows: 2 },
  { id: 'doDontRules', label: 'Always and never', hint: 'Short rules, for example: never smiles, always keeps the left hand covered.', kinds: ['character'], rows: 2 },
  { id: 'designNotes', label: 'Design notes', kinds: ['character', 'place', 'prop'], rows: 2 },
  { id: 'consistencyNotes', label: 'What must stay the same', kinds: ['character', 'place', 'prop'], rows: 2 },
  { id: 'propStatePrompt', label: 'State of the thing', kinds: ['prop'] },
  { id: 'leaveOut', label: 'What the picture must not contain', kinds: ['prop'] },
  { id: 'brandingColorNotes', label: 'Colours of the brand', kinds: ['prop'] },
  { id: 'brandingApplicationPrompt', label: 'Where the brand shows', kinds: ['prop'] },
  { id: 'scaleReferenceNote', label: 'Size next to a person', kinds: ['place', 'prop'] },
];

/** Whether the notes (rules, gestures, personality, design) go into the picture and video prompts. Off until the user turns it on, as on the Concept page. */
export const PROFILE_SWITCH = 'useNotesInPrompts' as const;

const PICTURE_KEYS = ['characterSheetUrl', 'turnaroundUrls', 'multiAngleUrls'] as const;
const PLAIN_KEYS = [...PROFILE_TEXT.map((entry) => entry.id), PROFILE_SWITCH, 'baseAge', 'tags', 'consistencyLocks', 'consistencyLockStates', 'characterBackground', 'baseReferenceMode', 'characterPerspective', 'environmentTimeOfDay', 'environmentCoverageZones', 'voiceOnly', 'priority'] as const;

const blank = (value: unknown): boolean => value == null || value === '' || (Array.isArray(value) && !value.length) || (typeof value === 'object' && !Array.isArray(value) && !Object.keys(value as object).length);

/** The detail of one project reference, without what the series keeps in its own fields and without the pictures (copied by the caller). */
export const profileOf = (reference: ReferenceItem, pictures: Partial<Pick<CastProfile, (typeof PICTURE_KEYS)[number]>> = {}): CastProfile => {
  const out: Record<string, unknown> = {};
  for (const key of PLAIN_KEYS) { const value = (reference as Record<string, unknown>)[key]; if (!blank(value)) out[key] = value; }
  for (const key of PICTURE_KEYS) { const value = pictures[key]; if (!blank(value)) out[key] = value; }
  return out as CastProfile;
};

/** Fills what the series does not have yet; nothing the series already holds is replaced. */
export const fillProfile = (old: CastProfile | undefined, next: CastProfile): CastProfile => {
  const out: Record<string, unknown> = { ...(old ?? {}) };
  for (const [key, value] of Object.entries(next)) if (blank(out[key]) && !blank(value)) out[key] = value;
  return out as CastProfile;
};

/** The fields a reference in an episode project gets from the cast member. */
export const profileFields = (member: Pick<CastMember, 'profile'>): Partial<ReferenceItem> => {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(member.profile ?? {})) if (!blank(value)) out[key] = value;
  return out as Partial<ReferenceItem>;
};

/** How much of the profile is filled, for the card summary. */
export const profileCount = (member: Pick<CastMember, 'profile'>): number => Object.entries(member.profile ?? {}).filter(([key, value]) => key !== PROFILE_SWITCH && !blank(value)).length;
