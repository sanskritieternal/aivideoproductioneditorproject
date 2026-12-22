// Plan 57, stage 1: what a speaking on-screen character can get from the chosen video model, and the shots where it will not match.
// Pure: no saved fields, no network. The route table comes from the plan's stage 0 results.
import type { ReferenceItem, ShotPrompt } from '../types';
import { profileFromLegacyFields, sanitizeProfile } from './characterVoice.ts';
import { modelSpeaksFromPrompt, resolveVoiceSource, type SpeakingModelOptions, type VoiceSource } from './videoNarrationPrompt.ts';

/**
 * What a model does with a character's line:
 * recording-required  it only works from a recorded voice (Aurora, H3 Lip Sync, LTX Audio-to-Video)
 * recording-optional  it can use a recorded voice and also works without one
 * speaks              it says the line from the prompt, in a voice of its own
 * silent              it makes no sound at all, or its sound is switched off
 */
export type DialogueCapability = 'recording-required' | 'recording-optional' | 'speaks' | 'silent';

const RECORDING_REQUIRED = new Set(['aurora-fal', 'h3-lipsync-fal', 'ltx-audio']);
const RECORDING_OPTIONAL = new Set([
  'ltx-23-pro', 'p-video', 'wan-v27-t2v-fal', 'wan-v27-i2v-fal', 'seedance-2-omni-fal', 'seedance-25-ref-fal',
]);

export const dialogueCapability = (modelId: string | null | undefined, options: SpeakingModelOptions = {}): DialogueCapability => {
  const id = String(modelId || '').toLowerCase();
  if (RECORDING_REQUIRED.has(id)) return 'recording-required';
  if (RECORDING_OPTIONAL.has(id)) return 'recording-optional';
  return modelSpeaksFromPrompt(id, options) ? 'speaks' : 'silent';
};

/** A shot whose line is spoken by a character the viewer sees. */
export const isOnScreenSpeaker = (shot: Pick<ShotPrompt, 'speakerType' | 'voiceoverText'>): boolean =>
  shot.speakerType === 'character' && Boolean(shot.voiceoverText?.trim());

// --- The choice and the route ------------------------------------------------------------------------------------------

/** How a speaking on-screen character gets their voice. 'auto' lets the model decide (see dialogueRouteFor). */
export type DialogueVoice = 'auto' | 'recording' | 'change' | 'speaks';
export const DIALOGUE_VOICES: DialogueVoice[] = ['auto', 'recording', 'change', 'speaks'];
export const DIALOGUE_VOICE_LABELS: Record<DialogueVoice, string> = {
  auto: 'Automatic',
  recording: 'Recorded voice into the model',
  change: 'Change the voice afterwards',
  speaks: 'Video model speaks',
};
export const DIALOGUE_VOICE_HINTS: Record<DialogueVoice, string> = {
  auto: 'A model that takes a recording gets the character\'s recorded voice. Any other speaking model says the line and its voice is then changed to the character\'s locked ElevenLabs voice, where there is one.',
  recording: 'The character\'s locked voice is recorded first and given to the model, which moves the mouth to it.',
  change: 'The model speaks the line; the finished clip\'s voice is then changed to the character\'s locked ElevenLabs voice.',
  speaks: 'The model speaks the line in a voice of its own; it can differ from clip to clip.',
};

export const isDialogueVoice = (value: unknown): value is DialogueVoice => typeof value === 'string' && (DIALOGUE_VOICES as string[]).includes(value);

/** A shot's choice, else the film's, else Automatic. */
export const resolveDialogueVoice = (shotChoice: unknown, filmChoice: unknown): DialogueVoice =>
  isDialogueVoice(shotChoice) ? shotChoice : isDialogueVoice(filmChoice) ? filmChoice : 'auto';

export type DialogueRoute = 'recording' | 'change' | 'speaks' | 'none';
export type RouteAnswer = { route: DialogueRoute; /** Why the choice cannot work on this model, or ''. */ problem: string };

/**
 * The route one shot takes. 'none' with a problem means the choice cannot work here (the Filming page warns and offers
 * Automatic); 'none' without one means the model makes no sound at all.
 */
export const dialogueRouteFor = (capability: DialogueCapability, choice: DialogueVoice, hasElevenLabsVoice: boolean): RouteAnswer => {
  const takesRecording = capability === 'recording-required' || capability === 'recording-optional';
  if (capability === 'silent') return { route: 'none', problem: '' };
  if (choice === 'auto') {
    if (takesRecording) return { route: 'recording', problem: '' };
    return { route: hasElevenLabsVoice ? 'change' : 'speaks', problem: '' };
  }
  if (choice === 'recording') return takesRecording ? { route: 'recording', problem: '' } : { route: 'none', problem: 'The model cannot take a recording' };
  if (capability === 'recording-required') return { route: 'none', problem: 'The model films only from a recording' };
  if (choice === 'speaks') return takesRecording ? { route: 'none', problem: 'The model works from a recording here' } : { route: 'speaks', problem: '' };
  // change
  if (takesRecording) return { route: 'none', problem: 'The model works from a recording here' };
  return hasElevenLabsVoice ? { route: 'change', problem: '' } : { route: 'none', problem: 'The character has no locked ElevenLabs voice' };
};

/** The character who speaks a shot, found the way the voiceover button finds them: the picked one, a name in the shot, else the first character. */
export const shotVoiceCharacter = (shot: { voiceCharacterId?: string; characters?: string[] }, references: ReferenceItem[]): ReferenceItem | undefined => {
  if (shot.voiceCharacterId) return references.find((ref) => ref.id === shot.voiceCharacterId);
  const names = (shot.characters || []).map((name) => name.toLowerCase());
  const cast = references.filter((ref) => ref.type === 'character');
  const named = cast.find((ref) => names.some((name) => name.includes(ref.name.toLowerCase()) || ref.name.toLowerCase().includes(name)));
  return named || cast[0];
};

/** True when the character's locked voice is an ElevenLabs voice (the only target the voice changer can use). */
export const hasElevenLabsVoice = (character: ReferenceItem | undefined): boolean => {
  if (!character) return false;
  const profile = sanitizeProfile(character.voiceProfile) || profileFromLegacyFields(character);
  return Boolean(profile && profile.engine === 'elevenlabs' && profile.voice);
};

export type DialogueWarningKind = 'recording-ignored' | 'recording-missing' | 'model-silent' | 'choice-impossible';

export type DialogueWarning = {
  shot: number;
  kind: DialogueWarningKind;
  message: string;
  /** One click that makes the shot work on this model; absent when only a different model or a recording helps. */
  fix?: { label: string; patch: Partial<Pick<ShotPrompt, 'voiceSource' | 'dialogueVoice'>> };
};

type ShotLike = Pick<ShotPrompt, 'shot' | 'speakerType' | 'voiceoverText' | 'voiceoverUrl' | 'voiceSource' | 'videoUrl'> & { dialogueVoice?: unknown; voiceCharacterId?: string; characters?: string[] };

/**
 * The speaking shots that will not come out right on this model, before any credit is spent. Shots that are already
 * filmed, and shots with no voice wanted, are left out. Nothing is changed here: each warning carries its own fix.
 */
export const dialogueWarnings = (
  shots: ShotLike[],
  modelId: string | null | undefined,
  modelName: string,
  projectSource: unknown,
  options: SpeakingModelOptions = {},
  cast: { references?: ReferenceItem[]; filmChoice?: unknown } = {},
): DialogueWarning[] => {
  const capability = dialogueCapability(modelId, options);
  const out: DialogueWarning[] = [];
  for (const shot of shots) {
    if (!isOnScreenSpeaker(shot) || shot.videoUrl) continue;
    const source: VoiceSource = resolveVoiceSource(shot.voiceSource, projectSource);
    if (source === 'none') continue;
    const hasRecording = Boolean(shot.voiceoverUrl);
    const choice = resolveDialogueVoice(shot.dialogueVoice, cast.filmChoice);
    if (choice !== 'auto' && capability !== 'silent') {
      const answer = dialogueRouteFor(capability, choice, hasElevenLabsVoice(shotVoiceCharacter(shot, cast.references || [])));
      if (answer.problem) {
        out.push({
          shot: shot.shot,
          kind: 'choice-impossible',
          message: `${answer.problem}: ${modelName} cannot do "${DIALOGUE_VOICE_LABELS[choice]}".`,
          fix: { label: 'Use Automatic', patch: { dialogueVoice: 'auto' } },
        });
        continue;
      }
    }
    if (capability === 'recording-required' && !hasRecording) {
      out.push({ shot: shot.shot, kind: 'recording-missing', message: `${modelName} films only from a recorded voice, and this shot has none.` });
    } else if (capability === 'speaks' && hasRecording && source !== 'model') {
      out.push({
        shot: shot.shot,
        kind: 'recording-ignored',
        message: `${modelName} cannot use a recording, so the mouth will not follow the recorded voice.`,
        fix: { label: 'Let the model speak', patch: { voiceSource: 'model' } },
      });
    } else if (capability === 'silent') {
      out.push({ shot: shot.shot, kind: 'model-silent', message: `${modelName} makes no sound here, so this character will not speak on screen.` });
    }
  }
  return out;
};

/** The warnings in one line each, grouped by what is wrong ("Veo cannot use a recording (shots 3, 8, 9)"). */
export const summarizeDialogueWarnings = (warnings: DialogueWarning[]): Array<{ kind: DialogueWarningKind; message: string; shots: number[]; fixable: boolean }> => {
  const groups = new Map<string, { kind: DialogueWarningKind; message: string; shots: number[]; fixable: boolean }>();
  for (const warning of warnings) {
    const key = `${warning.kind}|${warning.message}`;
    const group = groups.get(key) || { kind: warning.kind, message: warning.message, shots: [], fixable: Boolean(warning.fix) };
    group.shots.push(warning.shot);
    groups.set(key, group);
  }
  return [...groups.values()];
};
