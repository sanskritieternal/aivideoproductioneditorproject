// One narrator voice for the whole film. With "Video model speaks" every clip is generated on its own,
// so its voice is chosen again each time. A recorded voiceover is made once per line with the same
// provider and voice, then laid over clips that are filmed silent.

import { lockVoice, sanitizeProfile, type CharacterVoiceProfile } from './characterVoice.ts';
import { isRecordingOld, type ShotTracking } from './shotIdentity.ts';

export type NarrationProvider = 'elevenlabs' | 'gemini' | 'minimax';
export const NARRATION_PROVIDERS: NarrationProvider[] = ['elevenlabs', 'gemini', 'minimax'];
export const NARRATION_PROVIDER_LABELS: Record<NarrationProvider, string> = { elevenlabs: 'ElevenLabs', gemini: 'Gemini voice', minimax: 'MiniMax voice' };

/**
 * Who narrates. Three shapes, read in this order: a character whose locked voice narrates (`characterId`), the narrator's own voice with
 * any engine of the Voice page (`profile`), and the older provider and voice (a project saved before plan 55 has only these two).
 */
export type NarratorVoice = {
  provider?: NarrationProvider;
  /** ElevenLabs voice id, a Gemini voice name (e.g. "Kore") or a MiniMax voice id. Empty uses the provider's default. */
  voice?: string;
  /** The character whose locked voice narrates. */
  characterId?: string;
  /** The narrator's own voice. */
  profile?: CharacterVoiceProfile;
};

export const isNarratorVoice = (value: unknown): value is NarratorVoice => {
  if (!value || typeof value !== 'object') return false;
  const entry = value as NarratorVoice;
  return NARRATION_PROVIDERS.includes(entry.provider as NarrationProvider)
    || (typeof entry.characterId === 'string' && entry.characterId.length > 0)
    || Boolean(entry.profile && typeof entry.profile === 'object');
};

/** The narrator's own voice as a locked voice: the saved profile, or the older provider and voice (Gemini with no voice is Kore). Undefined when a character narrates. */
export const narratorOwnProfile = (narrator: NarratorVoice | undefined): CharacterVoiceProfile | undefined => {
  if (!narrator) return undefined;
  const saved = sanitizeProfile(narrator.profile);
  if (saved) return saved;
  if (!narrator.provider || !NARRATION_PROVIDERS.includes(narrator.provider)) return undefined;
  const voice = narrator.voice?.trim() || (narrator.provider === 'gemini' ? 'Kore' : '');
  return lockVoice({ engine: narrator.provider, voice, rate: 0, pitch: 0, volume: 0 }, {}, new Date(0).toISOString());
};

/** What is saved for the narrator's own voice: the profile, and for the three older providers also the provider and voice, so an older copy of the app still reads it. */
export const narratorFromProfile = (profile: CharacterVoiceProfile): NarratorVoice =>
  ({ profile, ...(NARRATION_PROVIDERS.includes(profile.engine as NarrationProvider) ? { provider: profile.engine as NarrationProvider, voice: profile.voice } : {}) });

export const GEMINI_VOICE_NAMES = ['Kore', 'Charon', 'Puck', 'Fenrir', 'Aoede', 'Orus', 'Zephyr', 'Leda'];

export type NarrationShot = { shot: number; voiceoverText?: string; voiceoverUrl?: string; voiceSource?: string; speakerType?: string; mediaBaseline?: ShotTracking };

/** A line said by someone on screen. It is never the narrator's to read (audit F-0106). */
export const isCharacterLine = (shot: NarrationShot): boolean => shot.speakerType === 'character' && Boolean(shot.voiceoverText?.trim());

/** Narrator lines to record: shots that have text and no recording, or one made for another line (all of them when `redo` is set). */
export const shotsToRecord = (shots: NarrationShot[], redo = false): NarrationShot[] =>
  shots.filter((shot) => Boolean(shot.voiceoverText?.trim()) && !isCharacterLine(shot) && (redo || !shot.voiceoverUrl || isRecordingOld(shot)));

/** Said with the question, so it is clear which lines the narrator does not read. */
export const characterLinesNote = (shots: NarrationShot[]): string => {
  const count = shots.filter(isCharacterLine).length;
  return count ? `${count} character line${count === 1 ? ' is' : 's are'} left out: the narrator does not read what a character says.` : '';
};

/**
 * The warning for the "Video model speaks" mode: more than a few spoken clips will each get a voice of
 * the model's choosing. Null when the project already uses recordings or has few spoken lines.
 */
export const modelVoiceWarning = (shots: NarrationShot[], projectSource: string | undefined, threshold = 3): string | null => {
  const spoken = shots.filter((shot) => {
    if (!shot.voiceoverText?.trim()) return false;
    const source = shot.voiceSource || projectSource || 'auto';
    if (source === 'provider' || source === 'none') return false;
    return source === 'model' || !shot.voiceoverUrl;
  });
  if (spoken.length <= threshold) return null;
  return `${spoken.length} clips will be spoken by the video model, each generated alone, so the voice can differ from clip to clip. For one steady voice, record the narration once and film the clips silent.`;
};

/** Seconds a line is expected to take at a calm documentary pace, for a quick check against the clip length. */
export const estimateSpeechSeconds = (text: string, wordsPerMinute = 150): number => {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.round((words / wordsPerMinute) * 600) / 10;
};
