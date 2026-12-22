// A character's voice: which engine and voice speaks for them, kept with the character so every page uses the same one.
// "Locking" a voice pins the engine, the voice and the speed, pitch and volume it was chosen with; a cloned voice also
// remembers where it came from and who agreed to it. Pure code (no browser), so it runs under node's test runner.

import { describeReference, sanitizeReference, type VoiceReference } from './voiceReference.ts';

export const VOICE_PROFILE_ENGINES = ['edge', 'azure', 'windows', 'local', 'gemini', 'sarvam', 'elevenlabs', 'minimax', 'custom'] as const;
export const ENGINE_NAMES: Record<string, string> = {
  edge: 'Edge', azure: 'Azure', windows: 'Windows', local: 'Local', gemini: 'Gemini', elevenlabs: 'ElevenLabs', minimax: 'MiniMax', custom: 'Server',
};

// ---------------------------------------------------------------- consent

/** Whose voice is in the samples. Cloning needs one of the first three; the last one stops it. */
export type ConsentAnswer = 'own' | 'agreed' | 'synthetic' | 'not-agreed';
export type VoiceConsentBasis = Exclude<ConsentAnswer, 'not-agreed'>;

export const CONSENT_ANSWERS: Array<{ id: ConsentAnswer; label: string; detail: string }> = [
  { id: 'own', label: 'It is my own voice', detail: 'The samples are me speaking.' },
  { id: 'agreed', label: 'The person agreed to this', detail: 'They know their voice will be copied for this project, and said yes. Write their name below.' },
  { id: 'synthetic', label: 'It is an AI-made voice', detail: 'Made by a video model or a voice engine, not recorded from a real person.' },
  { id: 'not-agreed', label: 'They have not agreed, or I am not sure', detail: 'Then the voice must not be copied.' },
];

export type VoiceConsent = { basis: VoiceConsentBasis; /** Who agreed, when basis is "agreed". */ person?: string; at: string };

export type ConsentCheck = { ok: boolean; message?: string; consent?: VoiceConsent };

/** Whether the answer lets a voice be cloned, with the consent to keep when it does. */
export const checkConsent = (answer: ConsentAnswer | '' | null | undefined, person: string, now: string = new Date().toISOString()): ConsentCheck => {
  if (!answer) return { ok: false, message: 'Say whose voice is in the samples first.' };
  if (answer === 'not-agreed') return { ok: false, message: 'A voice is only copied with the agreement of the person it belongs to. Ask them first, or use a different voice.' };
  const name = String(person || '').trim().replace(/\s+/g, ' ');
  if (answer === 'agreed' && name.length < 2) return { ok: false, message: 'Write the name of the person who agreed.' };
  return { ok: true, consent: { basis: answer, ...(name ? { person: name.slice(0, 80) } : {}), at: now } };
};

export const describeConsent = (consent: VoiceConsent | undefined): string => {
  if (!consent) return '';
  if (consent.basis === 'own') return 'Own voice';
  if (consent.basis === 'synthetic') return 'AI-made voice';
  return consent.person ? `${consent.person} agreed` : 'Person agreed';
};

// ---------------------------------------------------------------- the profile

export type CloneInfo = {
  provider: 'elevenlabs';
  voiceId: string;
  sampleCount: number;
  sampleSeconds: number;
  /** ElevenLabs wants the voice verified before it can speak. */
  requiresVerification: boolean;
  /** ElevenLabs says the samples match a protected voice in its library. */
  libraryMatch: boolean;
};

/** A voice made from a description (ElevenLabs Text to Voice) instead of from a recording: nobody's real voice, so there is no one to ask. */
export type DesignInfo = {
  provider: 'elevenlabs';
  voiceId: string;
  /** The words the voice was designed from. */
  description: string;
};

export type CharacterVoiceProfile = {
  engine: string;
  voice: string;
  rate: number;
  pitch: number;
  volume: number;
  lockedAt: string;
  clone?: CloneInfo;
  design?: DesignInfo;
  consent?: VoiceConsent;
  /** ElevenLabs only: the speech model the voice was locked with (absent = the default). */
  model?: string;
  /** The fingerprint of a clip that sounds the way this character should (research B4): new lines are compared with it. The clip itself is not kept. */
  reference?: VoiceReference;
};

export type VoiceSettingsLike = { engine: string; voice: string; rate: number; pitch: number; volume: number; model?: string };

/** Pins the voice chosen on the Voice page for a character. */
export const lockVoice = (settings: VoiceSettingsLike, extras: { clone?: CloneInfo; design?: DesignInfo; consent?: VoiceConsent; reference?: VoiceReference } = {}, now: string = new Date().toISOString()): CharacterVoiceProfile => ({
  engine: settings.engine, voice: settings.voice, rate: settings.rate, pitch: settings.pitch, volume: settings.volume, lockedAt: now,
  ...(extras.clone ? { clone: extras.clone } : {}),
  ...(extras.design ? { design: extras.design } : {}),
  ...(extras.consent ? { consent: extras.consent } : {}),
  ...(extras.reference ? { reference: extras.reference } : {}),
  ...(settings.engine === 'elevenlabs' && settings.model ? { model: settings.model } : {}),
});

/** A new locked voice keeps the reference of the one it replaces: the reference is what the character should sound like, whatever engine speaks it. */
export const keepReference = (previous: CharacterVoiceProfile | undefined, next: CharacterVoiceProfile): CharacterVoiceProfile =>
  (previous?.reference && !next.reference ? { ...next, reference: previous.reference } : next);

/** The profile with a reference kept (or, with null, taken away). */
export const withReference = (profile: CharacterVoiceProfile, reference: VoiceReference | null): CharacterVoiceProfile => {
  const { reference: _old, ...rest } = profile;
  return reference ? { ...rest, reference } : rest;
};

/** What to speak with: the same fields the Voice page uses. */
export const profileSettings = (profile: CharacterVoiceProfile): VoiceSettingsLike => ({
  engine: profile.engine, voice: profile.voice, rate: profile.rate, pitch: profile.pitch, volume: profile.volume,
  ...(profile.model ? { model: profile.model } : {}),
});

/** "hi-IN-SwaraNeural" is "Swara"; other voice names stay as they are. */
const shortVoice = (voice: string) => (/^[a-z]{2,3}-[A-Za-z0-9]{2,8}(-[A-Za-z0-9]+)*-[A-Za-z0-9]+Neural$/.test(voice)
  ? voice.split('-').slice(2).join(' ').replace(/Neural$/, '').replace(/Multilingual/, ' Multilingual').trim() : voice);

/** "Edge · Swara", "ElevenLabs · cloned voice", "ElevenLabs · designed voice". */
export const describeProfile = (profile: CharacterVoiceProfile): string => {
  const engine = ENGINE_NAMES[profile.engine] || profile.engine;
  const voice = profile.clone ? 'cloned voice' : profile.design ? 'designed voice' : shortVoice(profile.voice) || 'default voice';
  const tweaks = [
    profile.rate ? `speed ${profile.rate > 0 ? '+' : ''}${profile.rate}%` : '',
    profile.pitch ? `pitch ${profile.pitch > 0 ? '+' : ''}${profile.pitch} Hz` : '',
    profile.volume ? `volume ${profile.volume > 0 ? '+' : ''}${profile.volume}%` : '',
    profile.model ? `model ${profile.model}` : '',
  ].filter(Boolean);
  return `${engine} · ${voice}${tweaks.length ? ` (${tweaks.join(', ')})` : ''}`;
};

/** Why a locked voice cannot be used right now, or null. */
export const profileUnusableReason = (profile: CharacterVoiceProfile): string | null => {
  if (profile.clone?.requiresVerification) return 'ElevenLabs wants this cloned voice verified before it can speak. Verify it in your ElevenLabs account first.';
  if (profile.engine === 'elevenlabs' && !profile.voice.trim()) return 'The ElevenLabs voice id is empty.';
  return null;
};

const finite = (value: unknown, min: number, max: number, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
};

/** A profile read from a saved project: wrong shapes are dropped, numbers are clamped. */
export const sanitizeProfile = (value: unknown): CharacterVoiceProfile | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const input = value as Record<string, unknown>;
  if (typeof input.engine !== 'string' || !(VOICE_PROFILE_ENGINES as readonly string[]).includes(input.engine)) return undefined;
  const profile: CharacterVoiceProfile = {
    engine: input.engine,
    voice: typeof input.voice === 'string' ? input.voice.slice(0, 200) : '',
    rate: finite(input.rate, -50, 100), pitch: finite(input.pitch, -50, 50), volume: finite(input.volume, -50, 50),
    lockedAt: typeof input.lockedAt === 'string' ? input.lockedAt.slice(0, 40) : new Date(0).toISOString(),
  };
  if (input.engine === 'elevenlabs' && typeof input.model === 'string' && input.model.trim()) profile.model = input.model.trim().slice(0, 100);
  const clone = input.clone as Record<string, unknown> | undefined;
  if (clone && typeof clone === 'object' && clone.provider === 'elevenlabs' && typeof clone.voiceId === 'string' && clone.voiceId) {
    profile.clone = {
      provider: 'elevenlabs', voiceId: clone.voiceId.slice(0, 100), sampleCount: finite(clone.sampleCount, 0, 1000), sampleSeconds: finite(clone.sampleSeconds, 0, 100000),
      requiresVerification: clone.requiresVerification === true, libraryMatch: clone.libraryMatch === true,
    };
  }
  const design = input.design as Record<string, unknown> | undefined;
  if (design && typeof design === 'object' && design.provider === 'elevenlabs' && typeof design.voiceId === 'string' && design.voiceId) {
    profile.design = { provider: 'elevenlabs', voiceId: design.voiceId.slice(0, 100), description: typeof design.description === 'string' ? design.description.slice(0, 1000) : '' };
  }
  const reference = sanitizeReference(input.reference);
  if (reference) profile.reference = reference;
  const consent = input.consent as Record<string, unknown> | undefined;
  if (consent && typeof consent === 'object' && (consent.basis === 'own' || consent.basis === 'agreed' || consent.basis === 'synthetic')) {
    profile.consent = {
      basis: consent.basis,
      ...(typeof consent.person === 'string' && consent.person.trim() ? { person: consent.person.trim().slice(0, 80) } : {}),
      at: typeof consent.at === 'string' ? consent.at.slice(0, 40) : new Date(0).toISOString(),
    };
  }
  return profile;
};

// ---------------------------------------------------------------- the old ElevenLabs fields (plan 55)

/** The fields the Character Sheet wrote before voices were locked per engine. They stay saved so older tools keep working. */
export type LegacyVoiceFields = { elevenLabsVoiceId?: string; elevenLabsModelId?: string; elevenLabsOutputFormat?: string };

/** What a locked voice writes into the old fields: the ElevenLabs voice id, and nothing for any other engine. */
export const legacyVoicePatch = (profile: CharacterVoiceProfile): Pick<LegacyVoiceFields, 'elevenLabsVoiceId'> =>
  (profile.engine === 'elevenlabs' && profile.voice.trim() ? { elevenLabsVoiceId: profile.voice.trim() } : {});

/** The locked voice an old ElevenLabs id means, or undefined when the character has no id. Speed, pitch and volume stay neutral. */
export const profileFromLegacyFields = (fields: LegacyVoiceFields, now: string = new Date().toISOString()): CharacterVoiceProfile | undefined => {
  const voice = String(fields.elevenLabsVoiceId || '').trim();
  if (!voice) return undefined;
  const model = String(fields.elevenLabsModelId || '').trim();
  return lockVoice({ engine: 'elevenlabs', voice: voice.slice(0, 200), rate: 0, pitch: 0, volume: 0, ...(model ? { model: model.slice(0, 100) } : {}) }, {}, now);
};

/**
 * The character with no voice at all: the locked voice and the old ElevenLabs id and model are taken away together. Taking away only
 * the locked voice would bring it back, because an old id alone is migrated into a locked voice when the project is opened. The
 * output format stays: it is a setting of the files, not a voice.
 */
export const withoutVoice = <T extends { voiceProfile?: CharacterVoiceProfile } & LegacyVoiceFields>(reference: T): T => {
  const { voiceProfile: _profile, elevenLabsVoiceId: _id, elevenLabsModelId: _model, ...rest } = reference;
  return rest as unknown as T;
};

/**
 * Gives every character that has only an old ElevenLabs voice id a locked voice with the same id, so every page sees it.
 * A character that already has a locked voice is left as it is, no field is removed, and a second run changes nothing.
 * The same array comes back when nothing changed.
 */
export const migrateCharacterVoices = <T extends { type?: string; voiceProfile?: CharacterVoiceProfile } & LegacyVoiceFields>(references: T[], now: string = new Date().toISOString()): T[] => {
  let changed = false;
  const next = references.map((reference) => {
    if (reference.type !== 'character' || reference.voiceProfile) return reference;
    const profile = profileFromLegacyFields(reference, now);
    if (!profile) return reference;
    changed = true;
    return { ...reference, voiceProfile: profile };
  });
  return changed ? next : references;
};

// ---------------------------------------------------------------- finding a character

export type CharacterLike = { id: string; name: string; type?: string; voiceProfile?: CharacterVoiceProfile };

/** Lower case, no punctuation or symbols, single spaces: "  Dr. RAVI " matches "dr ravi". */
export const normalizeName = (name: string): string =>
  String(name || '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}]/gu, ' ').replace(/\s+/g, ' ').trim();

/**
 * The character a script's speaker name means: the same name, or the first word of a full name when only one
 * character starts with it ("Ravi" for "Ravi Sharma"). Null when none or several fit.
 */
export const findCharacterForSpeaker = <T extends CharacterLike>(speaker: string, characters: T[]): T | null => {
  const wanted = normalizeName(speaker);
  if (!wanted) return null;
  const people = characters.filter((entry) => !entry.type || entry.type === 'character');
  const exact = people.filter((entry) => normalizeName(entry.name) === wanted);
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return null;
  const byFirstWord = people.filter((entry) => normalizeName(entry.name).split(' ')[0] === wanted);
  return byFirstWord.length === 1 ? byFirstWord[0] : null;
};

export type CharacterVoiceMatch<T extends CharacterLike> = { character: T; profile: CharacterVoiceProfile };

/** The character and locked voice for a speaker name, only when the character has a voice that can be used. */
export const voiceForSpeaker = <T extends CharacterLike>(speaker: string, characters: T[]): CharacterVoiceMatch<T> | null => {
  const character = findCharacterForSpeaker(speaker, characters);
  const profile = character?.voiceProfile;
  return character && profile && !profileUnusableReason(profile) ? { character, profile } : null;
};

/** The reference voices of the characters that the group names (a speaker's name) stand for, by group name: what a drift check compares those clips with. */
export const referenceVoicesForGroups = <T extends CharacterLike>(groupNames: string[], characters: T[]): Record<string, { name: string; embedding: number[] }> => {
  const out: Record<string, { name: string; embedding: number[] }> = {};
  for (const name of groupNames) {
    if (!name) continue;
    const character = findCharacterForSpeaker(name, characters);
    const reference = character?.voiceProfile?.reference;
    if (character && reference) out[name] = { name: character.name, embedding: reference.embedding };
  }
  return out;
};

/** The locked voice of the character a shot names (voiceCharacterId), when it can be used. */
export const voiceForShot = <T extends CharacterLike>(voiceCharacterId: string | undefined, characters: T[]): CharacterVoiceMatch<T> | null => {
  if (!voiceCharacterId) return null;
  const character = characters.find((entry) => entry.id === voiceCharacterId);
  const profile = character?.voiceProfile;
  return character && profile && !profileUnusableReason(profile) ? { character, profile } : null;
};

export type VoiceSummary = { id: string; name: string; locked: boolean; voice?: string; engine?: string; cloned?: boolean; consent?: string; unusable?: string; reference?: string };

/** A short summary for agents and lists: the voice in words, never a voice id or a key. */
export const summarizeVoices = <T extends CharacterLike>(characters: T[]): VoiceSummary[] =>
  characters.filter((entry) => !entry.type || entry.type === 'character').map((entry) => {
    const profile = entry.voiceProfile;
    return profile
      ? {
        id: entry.id, name: entry.name, locked: true, voice: describeProfile(profile), engine: profile.engine, cloned: Boolean(profile.clone),
        consent: describeConsent(profile.consent) || undefined, unusable: profileUnusableReason(profile) || undefined,
        ...(profile.reference ? { reference: describeReference(profile.reference) } : {}),
      }
      : { id: entry.id, name: entry.name, locked: false };
  });
