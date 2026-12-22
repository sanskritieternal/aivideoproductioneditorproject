// The Character Sheet voice picker (plan 55 stage 2): what choosing an engine, a voice or a model does to a character's locked
// voice, and what is missing before an engine can speak. Pure code (no browser), so it runs under node's test runner.

import { VOICE_PROFILE_ENGINES, keepReference, lockVoice, type CharacterVoiceProfile } from './characterVoice.ts';
import { DEFAULT_VOICES } from './voiceDefaults.ts';

export type PickerEngine = (typeof VOICE_PROFILE_ENGINES)[number];

/** What the picker needs to know about this computer to say whether an engine can speak. Passed in so the checks are testable. */
export type VoiceEnvironment = {
  /** Which provider keys are saved on this computer. */
  keys: { gemini: boolean; elevenlabs: boolean; replicate: boolean; sarvam?: boolean };
  /** Whether the desktop app's bridge for this engine is there (Edge, Azure, Windows and Local voices run through it). */
  desktop: (engine: PickerEngine) => boolean;
  azureReady: boolean;
  /** The sentence saying why the custom voice server or endpoint is not ready, or null. */
  customProblem: string | null;
};

/** Why an engine cannot speak yet, in one sentence that says what to do, or null when nothing is known to be missing. */
export const engineProblem = (engine: PickerEngine, env: VoiceEnvironment): string | null => {
  if ((engine === 'edge' || engine === 'azure' || engine === 'windows' || engine === 'local') && !env.desktop(engine)) return 'This engine runs in the desktop app. In a browser tab it cannot speak.';
  if (engine === 'azure' && !env.azureReady) return 'Add your Azure Speech key and region on the Voice page first.';
  if (engine === 'gemini' && !env.keys.gemini) return 'No Gemini key is saved on this computer. Add it in Settings, AI providers.';
  if (engine === 'elevenlabs' && !env.keys.elevenlabs) return 'No ElevenLabs key is saved on this computer. Add it in Settings, AI providers.';
  if (engine === 'sarvam' && !env.keys.sarvam) return 'No Sarvam key is saved on this computer. Add it in Settings, AI providers.';
  if (engine === 'minimax' && !env.keys.replicate) return 'MiniMax voices use your Replicate key, and none is saved on this computer. Add it in Settings, AI providers.';
  if (engine === 'custom') return env.customProblem;
  return null;
};

const isEngine = (value: string): value is PickerEngine => (VOICE_PROFILE_ENGINES as readonly string[]).includes(value);

/**
 * A character's locked voice after a new engine is chosen. The voice becomes that engine's own starting voice (empty for an
 * ElevenLabs, MiniMax or custom voice, which is the user's own id). Speed, pitch, volume and the reference voice stay; a cloned or
 * designed voice and the ElevenLabs model belong to the old voice and go. Choosing the same engine again changes nothing.
 */
export const switchEngine = (previous: CharacterVoiceProfile | undefined, engine: string, now: string = new Date().toISOString()): CharacterVoiceProfile | undefined => {
  if (!isEngine(engine)) return previous;
  if (previous?.engine === engine) return previous;
  const next = lockVoice({ engine, voice: DEFAULT_VOICES[engine], rate: previous?.rate ?? 0, pitch: previous?.pitch ?? 0, volume: previous?.volume ?? 0 }, {}, now);
  return keepReference(previous, next);
};

/** The profile with another voice. Picking a different voice drops the clone or design note, which describes the old voice only. */
export const withVoice = (profile: CharacterVoiceProfile, voice: string): CharacterVoiceProfile => {
  const clean = voice.slice(0, 200);
  if (clean === profile.voice) return profile;
  const { clone: _clone, design: _design, consent: _consent, ...rest } = profile;
  return { ...rest, voice: clean };
};

/** The profile with the ElevenLabs model set, or back to the default when empty. Other engines have no model. */
export const withModel = (profile: CharacterVoiceProfile, model: string): CharacterVoiceProfile => {
  if (profile.engine !== 'elevenlabs') return profile;
  const clean = model.trim().slice(0, 100);
  const { model: _old, ...rest } = profile;
  return clean ? { ...rest, model: clean } : rest;
};

/** What a pick writes into the old fields so the pages that still read them agree: for ElevenLabs the voice id and model (cleared when empty). Other engines leave them. */
export const legacyPatchForPick = (profile: CharacterVoiceProfile): { elevenLabsVoiceId?: string; elevenLabsModelId?: string } =>
  (profile.engine === 'elevenlabs' ? { elevenLabsVoiceId: profile.voice.trim() || undefined, elevenLabsModelId: profile.model || undefined } : {});
