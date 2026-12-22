// Plan 57, stage 3: the speaking shots that are recorded with their character's locked voice and then filmed with the recording.
// Pure: it decides which shots are recorded and whether each line fits what the model can take; recording and filming are in the page.
import type { ReferenceItem, ShotPrompt } from '../types';
import { profileFromLegacyFields, sanitizeProfile } from './characterVoice.ts';
import { dialogueCapability, dialogueRouteFor, hasElevenLabsVoice, isOnScreenSpeaker, resolveDialogueVoice, shotVoiceCharacter } from './dialogueRoute.ts';
import { estimateSpeechSeconds } from './narratorVoice.ts';
import { resolveVoiceSource, type SpeakingModelOptions } from './videoNarrationPrompt.ts';
import { speechTurnsOf } from './dialogueSequences.ts';

/** What a model does with the length of a recording. 'follows': the clip is as long as the recording. 'fixed': the clip has the film's length. */
export type RecordingLimits = { length: 'follows' | 'fixed'; /** The longest recording the model is known to take, in seconds (a documented figure, or the most cautious of the sources found). */ maxSeconds?: number; note: string };

const LIMITS: Record<string, RecordingLimits> = {
  'aurora-fal': { length: 'follows', maxSeconds: 60, note: 'The clip is as long as the recording.' },
  'h3-lipsync-fal': { length: 'follows', maxSeconds: 900, note: 'The clip is as long as the recording, which must be at least 5 s.' },
  'ltx-audio': { length: 'follows', maxSeconds: 20, note: 'The clip follows the recording; one source lists 2 to 20 s.' },
  'ltx-23-pro': { length: 'follows', maxSeconds: 10, note: 'The recording sets the length; the app offers up to 10 s.' },
  'p-video': { length: 'follows', note: 'With a recording the duration is ignored and the clip follows it.' },
  'wan-v27-t2v-fal': { length: 'fixed', maxSeconds: 15, note: 'Recordings under 15 s are safe; the sources disagree about longer.' },
  'wan-v27-i2v-fal': { length: 'fixed', maxSeconds: 15, note: 'Recordings under 15 s are safe; the sources disagree about longer.' },
  'seedance-2-omni-fal': { length: 'fixed', note: 'The clip has the film\'s length.' },
  'seedance-25-ref-fal': { length: 'fixed', note: 'The clip has the film\'s length.' },
};

export const recordingLimits = (modelId: string | null | undefined): RecordingLimits | null => LIMITS[String(modelId || '').toLowerCase()] || null;

export type RecordingShot = Pick<ShotPrompt, 'shot' | 'speakerType' | 'voiceoverText' | 'voiceoverUrl' | 'voiceSource' | 'videoUrl'> & {
  dialogueVoice?: unknown; voiceCharacterId?: string; characters?: string[]; voiceoverDurationSeconds?: number;
};

export type RecordingFitStatus = 'fits' | 'too-long';
export type RecordingFit = {
  shot: number;
  seconds: number;
  source: 'recording' | 'planned' | 'estimate';
  /** The most the model takes for this shot (the clip length of a fixed-length model, the model's own limit), when there is one. */
  limit?: number;
  status: RecordingFitStatus;
};

export type RecordingPlan = {
  /** The shots to record now, in shot order. */
  toRecord: RecordingShot[];
  /** Every speaking shot that goes the recording route and has a line that does not fit, before any credit is spent. */
  fit: RecordingFit[];
  /** Speaking shots that go this route but whose character has no voice of their own chosen (the Settings default voice would speak). */
  noOwnVoice: Array<{ shot: number; character: string }>;
};

const round1 = (value: number) => Math.round(value * 10) / 10;

/** How long the line takes: the recording when there is one, else the length the Script Generator planned, else an estimate from the words. */
const lineLength = (shot: RecordingShot, recordedSeconds?: number): { seconds: number; source: RecordingFit['source'] } => {
  if (typeof recordedSeconds === 'number' && recordedSeconds > 0) return { seconds: recordedSeconds, source: 'recording' };
  const planned = Number(shot.voiceoverDurationSeconds);
  if (Number.isFinite(planned) && planned > 0) return { seconds: planned, source: 'planned' };
  return { seconds: estimateSpeechSeconds(shot.voiceoverText || ''), source: 'estimate' };
};

export type RecordingPlanInput = {
  shots: RecordingShot[];
  modelId: string | null | undefined;
  options?: SpeakingModelOptions;
  projectSource?: unknown;
  filmChoice?: unknown;
  references?: ReferenceItem[];
  /** The film's clip length in seconds (a model with a fixed length films every clip at it). */
  clipSeconds?: number;
  /** The length of a shot's saved recording, when it is known. */
  recordedSecondsOf?: (shot: RecordingShot) => number | undefined;
  /** Record the lines again even where a recording exists. */
  redo?: boolean;
};

/** True when this speaking shot goes the "recording into the model" route on this model. */
export const takesRecordingRoute = (shot: RecordingShot, input: Pick<RecordingPlanInput, 'modelId' | 'options' | 'projectSource' | 'filmChoice' | 'references'>): boolean => {
  if (!isOnScreenSpeaker(shot) || shot.videoUrl) return false;
  if (resolveVoiceSource(shot.voiceSource, input.projectSource) === 'none') return false;
  // A shot written for two speakers is refused (one voice would read both lines); the page names it.
  if (speechTurnsOf(shot, input.references).problem) return false;
  const capability = dialogueCapability(input.modelId, input.options);
  const choice = resolveDialogueVoice(shot.dialogueVoice, input.filmChoice);
  const character = shotVoiceCharacter(shot, input.references || []);
  return dialogueRouteFor(capability, choice, hasElevenLabsVoice(character)).route === 'recording';
};

export const planDialogueRecording = (input: RecordingPlanInput): RecordingPlan => {
  const limits = recordingLimits(input.modelId);
  const toRecord: RecordingShot[] = [];
  const fit: RecordingFit[] = [];
  const noOwnVoice: RecordingPlan['noOwnVoice'] = [];
  const ordered = [...input.shots].sort((a, b) => a.shot - b.shot);
  for (const shot of ordered) {
    if (!takesRecordingRoute(shot, input)) continue;
    if (input.redo || !shot.voiceoverUrl) toRecord.push(shot);
    const { seconds, source } = lineLength(shot, input.recordedSecondsOf?.(shot));
    const fixedLimit = limits?.length === 'fixed' && input.clipSeconds ? input.clipSeconds : undefined;
    const caps = [fixedLimit, limits?.maxSeconds].filter((value): value is number => typeof value === 'number');
    const limit = caps.length ? Math.min(...caps) : undefined;
    fit.push({ shot: shot.shot, seconds: round1(seconds), source, ...(limit !== undefined ? { limit } : {}), status: limit !== undefined && seconds > limit + 0.05 ? 'too-long' : 'fits' });
    const character = shotVoiceCharacter(shot, input.references || []);
    if (character && !hasLockedVoice(character)) noOwnVoice.push({ shot: shot.shot, character: character.name });
  }
  return { toRecord, fit, noOwnVoice };
};

/** True when the character has a voice chosen (locked profile or the older voice fields). */
const hasLockedVoice = (character: ReferenceItem): boolean => Boolean(sanitizeProfile(character.voiceProfile) || profileFromLegacyFields(character));

/** The lines that do not fit, in one sentence each, for the page. */
export const describeRecordingFit = (fit: RecordingFit[], limits: RecordingLimits | null, clipSeconds?: number): string[] =>
  fit.filter((line) => line.status === 'too-long').map((line) => {
    const how = line.source === 'recording' ? 'recorded' : line.source === 'planned' ? 'planned' : 'estimated from the words';
    const why = limits?.length === 'fixed' && clipSeconds && line.limit === clipSeconds ? `the ${clipSeconds} s clip` : 'what the model takes';
    return `Shot ${line.shot}: about ${line.seconds} s (${how}) is longer than ${why}${line.limit ? ` (${line.limit} s)` : ''}. Shorten the line or split the shot.`;
  });
