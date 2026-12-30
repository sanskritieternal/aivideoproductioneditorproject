/**
 * Agent tools for the ScriptFlow and Voice pages: split a script into clip-sized scenes, list the
 * prompt templates, list the free Edge voices, and speak text onto the Timeline.
 * The voice service is loaded only when a voice tool runs (it needs the browser and the desktop bridge).
 */
import { registerStudioToolModule, str, type StudioTool } from '../toolModules.ts';
import { CONFIRM_PROP, confirmSpending } from '../paidGuard.ts';
import { BUILT_IN_TEMPLATES, SPLIT_MODE_LABELS, buildScenePromptRequest, estimateNarrationSeconds, splitScript, type ScriptFlowSplitMode } from '../../services/scriptFlow.ts';
import {
  applyPronunciations, loadPronunciations, mergePronunciations, pronunciationContext, sanitizePronunciations, savePronunciations,
} from '../../services/voicePronunciation.ts';
import { CAPTION_FORMATS, CAPTION_SHAPES, captionsAtTimes, captionsForClip, describeTimingSource, type AssLook, type CaptionFormat, type CaptionShape } from '../../services/voiceTiming.ts';
import { describeScriptTools, parseDirectives, parseScriptText, planScript } from '../../services/voiceScript.ts';
import { acceptsCues, deliveryStyle, deliveryTags } from '../../services/voiceMood.ts';
import { TEST_ENGINES, TEST_ENGINE_LABELS, TEST_LANGUAGES, describeResult, formatReport, testLineFor, type EngineProbe, type EngineTestResult, type PageVoice, type TestEngineId } from '../../services/voiceSelfTest.ts';
import { checkLabel, compareSpoken } from '../../services/voiceQc.ts';
import { accountNotes, charactersAdvice, cloneAdvice, describeAccount, fetchAccount, type AccountFacts } from '../../services/elevenLabsAccount.ts';
import { describeLevelling, layoutDialogue, matchSpeakerLevels, trackLabel } from '../../services/voiceDialogue.ts';
import { LANGUAGES, findLanguage, fitVerdict, parseKeepList, translateScript } from '../../services/voiceTranslate.ts';
import { buildDubScript, languageFromCode, scopeToClip, segmentTranscript, speakerLabels } from '../../services/voiceDub.ts';
import { DUCK, applyOriginalSound, type OriginalSoundMode } from '../../services/voiceDuck.ts';
import { describeTrims, trimClip, type ClipTrim } from '../../services/voiceTrim.ts';
import { describeTuning, sanitizeTuning, type ElevenTuning } from '../../services/elevenLabsSettings.ts';
import { describeDeliveryOf, directLines, directionPrompt, linesOfSpeaker, parseDirectionAnswer } from '../../services/voiceDirect.ts';
import { VOICE_PROFILE_ENGINES, describeProfile, findCharacterForSpeaker, lockVoice, profileUnusableReason, referenceVoicesForGroups, sanitizeProfile, summarizeVoices, withReference, type CharacterVoiceProfile } from '../../services/characterVoice.ts';
import { REFERENCE_NOTE, describeReference, judgeNewLine, type MadeReference, type ReferenceCheck, type VoiceReference } from '../../services/voiceReference.ts';
import { getExtra, setExtra } from '../projectExtras.ts';
import { DEFAULT_VOICES } from '../../services/voiceDefaults.ts';
import type { ReferenceItem } from '../../types.ts';
import { DRIFT_NOTE } from '../../services/voiceDrift.ts';
import { DIARIZE_NOTE, describeTurns, labelWordsWithTurns, speakerIdOf, speakerName, summarizeTurns, type Turn } from '../../services/speakerTurns.ts';
import { describePipelineTextSelection, getPipelineTextAvailability, getResolvedPipelineTextSelection, isPaidTextSelection } from '../../services/pipelineTextService.ts';
import {
  COMMERCIAL_LABELS, CORE_LANGUAGE_LABELS, VOICE_MODELS, VOICE_MODELS_CHECKED, VOICE_MODEL_TASK_LABELS, filterVoiceModels,
  type CoreLanguage, type VoiceModelTask,
} from '../../services/voiceModels.ts';

const SPLIT_MODES = Object.keys(SPLIT_MODE_LABELS) as ScriptFlowSplitMode[];
const CAPTION_SHAPE_IDS = Object.keys(CAPTION_SHAPES) as CaptionShape[];
const CAPTION_FORMAT_HELP = 'srt (default), vtt, ass (subtitles with every word highlighted as it is said, with a colour for each speaker), remotion or words';
const ASS_PROPS = {
  shape: { type: 'string' as const, enum: CAPTION_SHAPE_IDS, description: 'For ass: the picture the file is made for, which sets the size and place of the text (default 16:9)' },
  karaoke: { type: 'boolean' as const, description: 'For ass: highlight each word as it is said (default true); false writes plain subtitles' },
};
/** The picture shape and karaoke choice of an ass file. */
const assLook = (args: Record<string, unknown>): AssLook => {
  const shape = CAPTION_SHAPES[args.shape as CaptionShape];
  return { ...(shape ? { width: shape.width, height: shape.height } : {}), ...(args.karaoke === false ? { karaoke: false } : {}) };
};
const ENGINES = ['edge', 'azure', 'windows', 'local', 'gemini', 'sarvam', 'elevenlabs', 'minimax', 'custom'] as const;

/** The character an agent means by a name or an id: the same rules as a speaker name in a script (the name, or its first word when only one fits). */
const findCharacter = (references: ReferenceItem[], wanted: string): ReferenceItem | null => {
  const key = String(wanted || '').trim();
  if (!key) return null;
  const people = references.filter((entry) => !entry.type || entry.type === 'character');
  return people.find((entry) => entry.id === key) ?? findCharacterForSpeaker(key, people);
};
const FREE_ENGINES: readonly string[] = ['edge', 'windows', 'local'];

type TranslationAsker = (prompt: string, shape: 'lines' | 'line') => Promise<string>;
let translationAsker: TranslationAsker | null = null;
/** Replaces the call to the text provider (for tests, which have no model to ask). */
export const setVoiceTranslationAsker = (asker: TranslationAsker | null) => { translationAsker = asker; };

type DubTranscriber = (item: { id: string; name: string; url: string; duration?: number }) => Promise<{ words: Array<{ text: string; start: number; end: number; speakerId?: string }>; languageCode?: string; provider: string }>;
let dubTranscriber: DubTranscriber | null = null;
/** Replaces the call to the transcription provider (for tests, which have none). */
export const setDubTranscriber = (transcriber: DubTranscriber | null) => { dubTranscriber = transcriber; };

type SelfTestRunner = { probe: () => EngineProbe[]; run: (engines: TestEngineId[], language: string, hearBack: boolean, page: PageVoice) => Promise<EngineTestResult[]> };
let selfTestRunner: SelfTestRunner | null = null;
/** Replaces the voice self-test (for tests, which have no engines). */
export const setSelfTestRunner = (runner: SelfTestRunner | null) => { selfTestRunner = runner; };

type DirectionAsker = (prompt: string) => Promise<string>;
let directionAsker: DirectionAsker | null = null;
/** Replaces the question to the text provider about a direction (for tests, which have no provider). */
export const setDirectionAsker = (asker: DirectionAsker | null) => { directionAsker = asker; };

type AccountReader = (key: string) => Promise<AccountFacts>;
let accountReader: AccountReader | null = null;
/** Replaces the call to the ElevenLabs subscription (for tests, which have no account). */
export const setAccountReader = (reader: AccountReader | null) => { accountReader = reader; };

type VoiceCleaner = (item: { id: string; name: string; type: string; url: string; duration?: number }, options: Record<string, unknown>) => Promise<{ item: { id: string; name: string; duration?: number } & Record<string, unknown>; report: Record<string, unknown>; summary: string }>;
let voiceCleaner: VoiceCleaner | null = null;
/** Replaces the cleaning of a clip (for tests, which have no audio decoder). */
export const setVoiceCleaner = (cleaner: VoiceCleaner | null) => { voiceCleaner = cleaner; };

type VoiceConverter = (
  item: { id: string; name: string; url: string; duration?: number; prompt?: string },
  target: { voiceId: string; label: string },
  options: { removeBackgroundNoise?: boolean; language?: string },
) => Promise<{ item: Record<string, unknown> & { id: string; name: string; duration?: number; wordTimings?: unknown[] }; model: { id: string; name: string }; warning: string }>;
let voiceConverter: VoiceConverter | null = null;
/** Replaces the call to the ElevenLabs voice changer (for tests, which have no account). */
export const setVoiceConverter = (converter: VoiceConverter | null) => { voiceConverter = converter; };

/** Reads a script file at a path into chapters (the desktop app reads the bytes; the page's reader cuts them). Tests replace it. */
type ScriptFileReader = (path: string, options?: { ocr?: boolean }) => Promise<import('../../services/scriptImport.ts').ImportedScript>;
let scriptFileReader: ScriptFileReader | null = null;
export const setScriptFileReader = (reader: ScriptFileReader | null) => { scriptFileReader = reader; };
const readScriptFileAtPath: ScriptFileReader = async (filePath, options = {}) => {
  const bridge = typeof window !== 'undefined' ? (window as { electron?: { scriptFile?: { read: (payload: { path: string }) => Promise<{ ok: boolean; name?: string; bytes?: Uint8Array; error?: string }> } } }).electron?.scriptFile : undefined;
  if (!bridge) throw new Error('Reading a script file by path needs the desktop app.');
  const result = await bridge.read({ path: filePath });
  if (!result.ok || !result.bytes) throw new Error(result.error || 'The file could not be read.');
  const { readScriptFile } = await import('../../services/scriptFileImport');
  // The OCR is only asked for when the PDF turns out to be a scan, so ocr: true does no harm on a PDF that has text.
  const ocr = options.ocr ? { readPage: async (png: Uint8Array) => (await (await import('../../services/scriptOcrFlow')).installedOcrEngine()).readPage(png) } : undefined;
  return readScriptFile(new File([result.bytes as BlobPart], result.name || 'script.txt'), ocr ? { ocr } : {});
};

/** Whether the transcription provider chosen in Settings is the offline one (Whisper on this computer): free, so the tools that transcribe ask for no confirm. */
const transcriptionFree = async (): Promise<boolean> => {
  try { return (await import('../../services/transcriptionService.ts')).transcriptionIsFree(); } catch { return false; }
};

/** The offline speaker tools (who speaks, does a voice stay the same): in the app they run in the desktop app's worker; tests replace them. */
type SpeakerRunner = {
  status: () => Promise<{ available: boolean; installed: boolean }>;
  check: (clips: Array<{ id: string; name: string; group?: string | null; item: unknown }>, options: { referenceId?: string; references?: Record<string, { name: string; embedding: ArrayLike<number> }> }) => Promise<{ rows: Array<Record<string, unknown>>; groups: Array<Record<string, unknown>>; summary: string; referenceMissing?: string }>;
  diarize: (item: unknown, options: { speakers?: number; threshold?: number; from?: number; to?: number }) => Promise<{ turns: Turn[]; speakers: number; asked?: number; seconds: number; workMs: number }>;
  /** Keeps the voice of a clip as a reference (the fingerprint only). */
  fingerprint: (item: unknown, label: string) => Promise<MadeReference>;
  /** How a new line compares with a reference. */
  lineCheck: (item: unknown, reference: VoiceReference) => Promise<ReferenceCheck>;
};
let speakerRunner: SpeakerRunner | null = null;
/** Replaces the speaker tools (for tests, which have no desktop app and no models). */
export const setSpeakerRunner = (runner: SpeakerRunner | null) => { speakerRunner = runner; };
const realSpeakerRunner = (): SpeakerRunner => ({
  status: async () => {
    const status = await (await import('../../services/localSpeaker')).fetchLocalSpeakerStatus();
    return { available: Boolean(status), installed: Boolean(status?.installed) };
  },
  check: async (clips, options) => (await import('../../services/localSpeaker')).checkClipsForDrift(clips as Parameters<typeof import('../../services/localSpeaker').checkClipsForDrift>[0], options),
  diarize: async (item, options) => (await import('../../services/localSpeaker')).diarizeClip(item as Parameters<typeof import('../../services/localSpeaker').diarizeClip>[0], options),
  fingerprint: async (item, label) => (await import('../../services/localSpeaker')).referenceFromClip(item as Parameters<typeof import('../../services/localSpeaker').referenceFromClip>[0], label),
  lineCheck: async (item, reference) => (await import('../../services/localSpeaker')).checkLineAgainstReference(item as Parameters<typeof import('../../services/localSpeaker').checkLineAgainstReference>[0], reference),
});

/** Tells the person in the app that a run is waiting for them (the tool result tells the agent). Nothing happens where there is no page, as in tests. */
const tellThePerson = async (message: string): Promise<void> => {
  try { (await import('../../services/appDialogs.ts')).notify(message, { tone: 'warning' }); } catch { /* no page, no notice */ }
};
const SPEAKER_TOOLS_NOT_INSTALLED = 'The speaker tools are not installed yet. Ask the user to open the Voice page, find "Speaker tools (offline)" and press Install (two files, about 36 MB, from the official sherpa-onnx release); an agent cannot install them.';
/** Throws a sentence that says what to do when the speaker tools cannot run; returns the runner when they can. */
const requireSpeakerTools = async (): Promise<SpeakerRunner> => {
  const runner = speakerRunner || realSpeakerRunner();
  const status = await runner.status();
  if (!status.available) throw new Error('The speaker tools run in the desktop app.');
  if (!status.installed) throw new Error(SPEAKER_TOOLS_NOT_INSTALLED);
  return runner;
};

/**
 * What voice_speak reads: the text with the Voice page's pronunciation list applied, unless turned off. The voice (its id) decides which
 * entries for one voice or language count; the language comes from the voice's name or the letters of the text.
 */
export const voiceSpeakText = (text: string, usePronunciations = true, voice?: string) =>
  (usePronunciations ? applyPronunciations(text, loadPronunciations(), pronunciationContext(voice, text)) : text);

const tools: StudioTool[] = [
  {
    name: 'scriptflow_split',
    description: 'Splits a script into scenes the way the ScriptFlow page does (scene headings, paragraphs, lines, clip-sized pieces of whole sentences, or dialogue: one scene for each speaker turn, with the speaker and mood; a line that starts with // is a comment and is never a scene). Read-only: returns the scenes with their estimated narration length.',
    parameters: {
      type: 'object',
      properties: {
        script: { type: 'string', description: 'The script or narration text' },
        mode: { type: 'string', enum: SPLIT_MODES, description: 'Default auto: headings when present, else dialogue when two or more people speak ("Ravi: …", "Meera (worried): …"), else paragraphs' },
        clipSeconds: { type: 'number', minimum: 2, maximum: 30, description: 'For mode "words": target clip length (about 2.5 words a second). Default 8.' },
      },
      required: ['script'],
    },
    handler: async (args) => {
      const mode = SPLIT_MODES.includes(args.mode as ScriptFlowSplitMode) ? args.mode as ScriptFlowSplitMode : 'auto';
      const clipSeconds = typeof args.clipSeconds === 'number' ? args.clipSeconds : 8;
      const scenes = splitScript(str(args, 'script'), { mode, targetWords: Math.round(clipSeconds * 2.5) });
      return { count: scenes.length, scenes: scenes.map((scene, index) => ({ scene: index + 1, slugline: scene.slugline, speaker: scene.speaker, mood: scene.mood, text: scene.text, narrationSeconds: estimateNarrationSeconds(scene.text) })) };
    },
  },
  {
    name: 'scriptflow_templates',
    description: 'Lists the built-in ScriptFlow prompt templates (style instructions for writing one video prompt per scene). Pass templateId and a scene to get the exact instruction ScriptFlow sends to the text model.',
    parameters: {
      type: 'object',
      properties: {
        templateId: { type: 'string', description: 'Template to build an instruction with' },
        sceneText: { type: 'string', description: 'Scene text for the instruction' },
        aspectRatio: { type: 'string', enum: ['16:9', '9:16', '1:1'] },
        styleNotes: { type: 'string', description: 'What stays the same in every scene' },
      },
    },
    handler: async (args) => {
      const templates = BUILT_IN_TEMPLATES.map(({ id, name, category, description }) => ({ id, name, category, description }));
      const template = BUILT_IN_TEMPLATES.find((entry) => entry.id === args.templateId);
      if (!template || typeof args.sceneText !== 'string') return { templates };
      return {
        templates,
        instruction: buildScenePromptRequest({
          template, scene: { text: args.sceneText }, index: 0, total: 1,
          aspectRatio: typeof args.aspectRatio === 'string' ? args.aspectRatio : undefined,
          styleNotes: typeof args.styleNotes === 'string' ? args.styleNotes : undefined,
        }),
      };
    },
  },
  {
    name: 'voice_list_edge_voices',
    description: 'Lists the free Microsoft Edge neural voices (desktop app only). Filter by language code ("hi", "en-IN"), gender or a search word. Use a returned name with voice_speak.',
    parameters: {
      type: 'object',
      properties: {
        language: { type: 'string', description: 'Language ("hi") or locale ("hi-IN")' },
        gender: { type: 'string', enum: ['Female', 'Male'] },
        query: { type: 'string', description: 'Search name, language or style' },
        limit: { type: 'number', minimum: 1, maximum: 400, description: 'Default 40' },
      },
    },
    handler: async (args) => {
      const voice = await import('../../services/voiceStudio');
      const all = await voice.fetchEdgeVoices();
      const found = voice.filterEdgeVoices(all, {
        locale: typeof args.language === 'string' ? args.language : undefined,
        gender: typeof args.gender === 'string' ? args.gender : undefined,
        query: typeof args.query === 'string' ? args.query : undefined,
      });
      const limit = typeof args.limit === 'number' ? Math.round(args.limit) : 40;
      return { total: all.length, matches: found.length, voices: found.slice(0, limit).map(({ name, locale, gender, styles }) => ({ name, locale, gender, styles })) };
    },
  },
  {
    name: 'voice_speak',
    description: 'Speaks text with the Voice page engines and adds the clip to the Media Bin, optionally on a free audio track (at the playhead unless start is given). engine "edge" is free (desktop app, voice like "en-US-AriaNeural" or "hi-IN-SwaraNeural"); "windows" is free and offline (voice like "Microsoft Zira Desktop"); "local" is free and offline too (Kokoro, English and Hindi; voice like "af_heart", "bm_george" or the Hindi "hf_alpha" and "hm_omega"; the model must have been installed on the Voice page, an agent cannot install it, and it takes about 2 s of work per second of speech on a weak PC); azure (same voice names as edge, needs an Azure key set on the Voice page), gemini, elevenlabs and minimax spend credits and need confirm: true. "custom" is the voice server set up on the Voice page (VoiceStudio, voxwell, Mirli or any OpenAI-style server): free on this computer or your own network, but a service outside your network spends money and needs confirm: true; the voice is a voice name or id of that server (see voice_server_get). The text may hold directives: [pause 1s], [pause 500ms], [beat], [long pause] (real silence, at most 10 s) and [[shown|spoken]] (captions show the first, the voice says the second, for example [[NPX|N P X]]); any other [tag] is not spoken. Never write stage directions such as (whispering) in the text: the voice would say them aloud. Check a script first with voice_script_check. With character, when the character has a reference voice (voice_character_reference_set) the new line is compared with it (offline, needs the speaker tools): a line that sounds like a different voice is added to the Media Bin but not placed, and the result says needsYou: true with a message. Stop and ask the user; after they listened, place it with voice_dialogue_place or speak it again (ignoreReference: true places it at once). The referenceCheck in the result gives the verdict and similarity, or says why no comparison was made. To build a scene with several speakers, make each line with placeOnTimeline: false and then place them all with voice_dialogue_place.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'What the voice says; may hold [pause 1s], [beat], [long pause], [[shown|spoken]], and [mood: worried], [whispering] or [speed: 1.2] (how the whole line is said: speed, pitch and volume of Edge, Azure and Windows voices, speed only for MiniMax, a local voice and a custom server, speed, stability and style of an ElevenLabs voice, nothing for Gemini; never spoken)' },
        engine: { type: 'string', enum: [...ENGINES], description: 'Default edge' },
        voice: { type: 'string', description: 'Edge/Azure voice name, Windows voice name, local voice id (af_heart, am_michael, bf_emma, hf_alpha, hm_omega…), Gemini voice (Kore, Puck…), ElevenLabs voice id or MiniMax voice id' },
        character: { type: 'string', description: 'Speak with the locked voice of this character (name or id; see voice_characters_list) instead of engine and voice: its engine, voice, speed, pitch, volume and model exactly as locked. Not together with engine or voice.' },
        rate: { type: 'number', minimum: -50, maximum: 100, description: 'Edge, Azure, MiniMax and custom server: speed change in percent' },
        pitch: { type: 'number', minimum: -50, maximum: 50, description: 'Edge: pitch change in Hz' },
        volume: { type: 'number', minimum: -50, maximum: 50, description: 'Edge: volume change in percent' },
        model: { type: 'string', description: 'ElevenLabs only: the speech model id (default eleven_multilingual_v2). Models list different languages: a text in a script the default does not list (Gujarati, for one) needs a model that lists it.' },
        elevenSettings: {
          type: 'object',
          description: 'ElevenLabs only: the voice settings for this line, each replacing the voice\'s own stored value (a field left out stays the voice\'s own; a mood or [speed:] in the text is added on top). Not sent with a model that takes none (Eleven v3 and later, or a model the account lists as taking no style).',
          properties: {
            speed: { type: 'number', minimum: 0.7, maximum: 1.2, description: '1 is the voice\'s own speed' },
            stability: { type: 'number', minimum: 0, maximum: 1, description: 'Lower: broader emotional range; higher: steadier' },
            similarity: { type: 'number', minimum: 0, maximum: 1, description: 'How closely it sticks to the original voice (similarity_boost)' },
            style: { type: 'number', minimum: 0, maximum: 1, description: 'Exaggeration of the voice\'s manner' },
            speakerBoost: { type: 'boolean', description: 'use_speaker_boost' },
          },
        },
        placeOnTimeline: { type: 'boolean', description: 'Default true' },
        start: { type: 'number', minimum: 0, description: 'Timeline seconds (default: playhead)' },
        ignoreReference: { type: 'boolean', description: 'With character: place the line even when it sounds like a different voice than the character\'s reference voice (after a person listened to it). Default false: such a line is added to the Media Bin but not placed, and the result says needsYou.' },
        applyPronunciations: { type: 'boolean', description: 'Read the text with the Voice page pronunciation list (whole-word "Write → Say as" replacements). Default true. The clip keeps the text as written.' },
        ...CONFIRM_PROP,
      },
      required: ['text'],
    },
    handler: async (args, ctx) => {
      const text = str(args, 'text');
      // A character's locked voice is spoken as it was locked.
      const characterAsked = typeof args.character === 'string' ? args.character.trim() : '';
      let locked: CharacterVoiceProfile | null = null;
      let lockedName = '';
      if (characterAsked) {
        if ((typeof args.engine === 'string' && args.engine) || (typeof args.voice === 'string' && args.voice.trim())) throw new Error('Pass either character, or engine and voice, not both.');
        const character = findCharacter((getExtra(ctx, 'references') ?? []) as ReferenceItem[], characterAsked);
        if (!character) throw new Error(`There is no character "${characterAsked}" in the project (see voice_characters_list).`);
        if (!character.voiceProfile) throw new Error(`${character.name} has no locked voice yet: lock one with voice_character_voice_set or in Character voices.`);
        const why = profileUnusableReason(character.voiceProfile);
        if (why) throw new Error(`${character.name}: ${why}`);
        locked = character.voiceProfile;
        lockedName = character.name;
      }
      const engine = locked && (ENGINES as readonly string[]).includes(locked.engine) ? locked.engine as typeof ENGINES[number] : (ENGINES as readonly string[]).includes(args.engine as string) ? args.engine as typeof ENGINES[number] : 'edge';
      // The custom server is free on this computer or your network; one outside it is a paid service.
      const paid = engine === 'custom' ? (await import('../../services/voiceStudio')).engineIsPaid('custom') : !FREE_ENGINES.includes(engine);
      if (paid) await confirmSpending('voice_speak', args, engine === 'custom' ? 'Speech with a voice server outside your network' : `Speech with ${engine}`);
      const usePronunciations = args.applyPronunciations !== false;
      const voice = await import('../../services/voiceStudio');
      const { speakScripted, planVoiceLine } = await import('../../services/voiceScripted');
      const num = (key: string) => (locked ? Number((locked as unknown as Record<string, unknown>)[key]) || 0 : typeof args[key] === 'number' ? args[key] as number : 0);
      const modelAsked = locked ? (locked.model || '') : (typeof args.model === 'string' ? args.model.trim() : '');
      // The ElevenLabs voice settings asked for, kept to their ranges; nothing when none is given.
      const asked = (args.elevenSettings && typeof args.elevenSettings === 'object' ? args.elevenSettings : {}) as Record<string, unknown>;
      const tuned: ElevenTuning | undefined = sanitizeTuning({ speed: asked.speed, stability: asked.stability, similarity_boost: asked.similarity, style: asked.style, use_speaker_boost: asked.speakerBoost });
      const settings = {
        engine,
        voice: locked ? locked.voice : typeof args.voice === 'string' && args.voice.trim() ? args.voice.trim() : voice.DEFAULT_VOICE_FOR[engine],
        rate: num('rate'), pitch: num('pitch'), volume: num('volume'),
        ...(engine === 'elevenlabs' && modelAsked ? { model: modelAsked } : {}),
        ...(engine === 'elevenlabs' && tuned ? { elevenSettings: tuned } : {}),
      };
      // Pauses and [[shown|spoken]] are handled here, so the voice never reads a directive aloud.
      const plan = planVoiceLine(text, settings);
      const spoken = voiceSpeakText(plan.spoken, usePronunciations, settings.voice);
      const item = await speakScripted(text, settings, { pronunciations: usePronunciations ? loadPronunciations() : [] });
      const warnings = plan.notes.filter((note) => note.level === 'warn').map((note) => note.message);
      const read = {
        ...(locked ? { character: lockedName, lockedVoice: describeProfile(locked) } : {}),
        ...(spoken !== text ? { spokenText: spoken } : {}),
        // What captions show: the text without directives.
        ...(plan.shown !== text.trim() ? { captionText: plan.shown } : {}),
        ...(plan.pauses ? { pauses: plan.pauses, pauseSeconds: plan.pauseSeconds } : {}),
        ...(plan.chunked ? { spokenInPieces: plan.speechParts } : {}),
        ...(engine === 'elevenlabs' && tuned ? { elevenSettings: describeTuning(tuned) } : {}),
        // Sound cues like [laughs]: sent where they stand to Eleven v3 and later models, left out for every other voice.
        ...(plan.cues?.length ? { soundCues: plan.cues, soundCuesSent: Boolean(plan.cuesSent) } : {}),
        ...(warnings.length ? { warnings } : {}),
        // Edge clips carry the time of every word; voice_captions turns them into subtitles.
        ...(item.wordTimings?.length ? { wordTimings: item.wordTimings.length } : {}),
      };
      // A character with a reference voice: the new line is compared with it before it goes on the Timeline, and one that sounds like a different voice waits for a person.
      const judged = locked?.reference ? await judgeNewLine(speakerRunner || realSpeakerRunner(), item, locked.reference, lockedName, { ignore: args.ignoreReference === true }) : null;
      const referenceInfo = judged ? judged.info : {};
      if (judged?.stop) {
        ctx.actions.addMediaItem(item);
        await tellThePerson(String(judged.message));
        return { mediaId: item.id, duration: item.duration, placed: false, needsYou: true, message: judged.message, ...referenceInfo, ...read };
      }
      if (args.placeOnTimeline === false) {
        ctx.actions.addMediaItem(item);
        return { mediaId: item.id, duration: item.duration, placed: false, ...referenceInfo, ...read };
      }
      const { placeSounds } = await import('../../services/cueTimeline.ts');
      const start = typeof args.start === 'number' ? args.start : ctx.getState().playheadPosition;
      const result = placeSounds(ctx, [{ media: item, start, kind: 'voice' }]);
      return { mediaId: item.id, duration: item.duration, placed: result.placed === 1, start, ...referenceInfo, ...read };
    },
  },
  {
    name: 'voice_dialogue_place',
    description: 'Places voice clips from the Media Bin on the Timeline as a dialogue, in the order given: every speaker gets an audio track of their own, named after them ("Ravi", "Meera"; lines without a speaker share "Voice"), with natural turn-taking gaps (about 0.35 s when the speaker changes, about 0.21 s when the same one goes on, small fixed variations, no gap next to a pause the script wrote), and a line marked interrupts starts 0.3 s before the line it cuts into ends. A speaker who is louder than the others is turned down to the quietest speaker (never boosted) unless levelSpeakers is false. Make the lines first with voice_speak (placeOnTimeline: false). Silent clips (a line that was only a [pause]) keep their time but get no clip on the Timeline. start and end in the answer are where the dialogue begins and ends on the Timeline, in seconds (the earliest start and the latest end of its lines, so lines given a start of their own are counted where they were put); each line also says where it went.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        lines: {
          type: 'array',
          description: 'The clips in speaking order',
          items: {
            type: 'object',
            properties: {
              mediaId: { type: 'string', description: 'Media Bin id of the voice clip (returned by voice_speak)' },
              speaker: { type: 'string', description: 'Who says it' },
              interrupts: { type: 'boolean', description: 'Starts while the line before it (another speaker) is still finishing' },
              silent: { type: 'boolean', description: 'The clip is only a pause: it takes time but is not placed' },
              start: { type: 'number', minimum: 0, description: 'Timeline seconds where this line starts, instead of the natural gap after the line before (for a dub: where the original was said)' },
              leadingPause: { type: 'boolean', description: 'The line starts with a pause the script wrote' },
              trailingPause: { type: 'boolean', description: 'The line ends with a pause the script wrote' },
              speed: { type: 'number', minimum: 0.5, maximum: 2, description: 'Play the clip faster (above 1) or slower, with its pitch kept when exported (default 1). For a dub line that is a little too long: the speed voice_dub_fit gave. The line then takes its length divided by this on the Timeline.' },
            },
            required: ['mediaId'],
          },
        },
        start: { type: 'number', minimum: 0, description: 'Timeline seconds for the first line (default: after the last sound on an audio track)' },
        gaps: { type: 'string', enum: ['natural', 'none'], description: 'natural (default) or none: back to back' },
        tracks: { type: 'boolean', description: 'A track per speaker (default true); false puts every line on a shared "Voice" track' },
        levelSpeakers: { type: 'boolean', description: 'Turn louder speakers down to the quietest (default true; needs the app, not available in a plain test)' },
        trim: { type: 'boolean', description: 'Cut the quiet at the start and end of each clip when it is placed (default true): the Timeline clip begins at the first sound (with 0.08 s of air) and ends after the last, the audio itself is not changed, and the gaps, a dub line\'s start and its fit are measured from the speech. Found from the clip\'s own word times or speech map; a clip with neither is placed whole. false places every clip whole.' },
      },
      required: ['lines'],
    },
    handler: async (args, ctx) => {
      const rows = Array.isArray(args.lines) ? args.lines : [];
      if (!rows.length) throw new Error('Pass the lines in speaking order: [{ mediaId, speaker }, …].');
      if (rows.length > 500) throw new Error('At most 500 lines at a time.');
      const state = ctx.getState();
      const lines = rows.map((row, index) => {
        const entry = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
        const mediaId = typeof entry.mediaId === 'string' ? entry.mediaId : '';
        const media = state.mediaItems.find((item) => item.id === mediaId);
        if (!media) throw new Error(`Line ${index + 1}: there is no media item "${mediaId}" in the Media Bin.`);
        if (media.type !== 'audio') throw new Error(`Line ${index + 1}: "${media.name}" is not an audio clip.`);
        return {
          media, speaker: typeof entry.speaker === 'string' && entry.speaker.trim() ? entry.speaker.trim() : null,
          silent: entry.silent === true, interrupts: entry.interrupts === true, leadingPause: entry.leadingPause === true, trailingPause: entry.trailingPause === true,
          start: typeof entry.start === 'number' && Number.isFinite(entry.start) && entry.start >= 0 ? entry.start : undefined,
          speed: typeof entry.speed === 'number' && Number.isFinite(entry.speed) && entry.speed >= 0.5 && entry.speed <= 2 ? entry.speed : 1,
        };
      });
      const audioTracks = new Set(state.timelineTracks.filter((track) => track.type === 'audio').map((track) => track.id));
      const audioEnd = Math.max(0, ...state.timelineClips.filter((clip) => audioTracks.has(clip.trackId)).map((clip) => clip.end));
      const origin = typeof args.start === 'number' ? Math.max(0, args.start) : audioEnd;
      const useTracks = args.tracks !== false;
      // The quiet round each clip is cut unless asked not to: the clip then takes only its speech, and the gaps follow that.
      const trims: ClipTrim[] = lines.map((line) => {
        const whole: ClipTrim = { sourceIn: 0, length: line.media.duration || 5, lead: 0, trail: 0, trimmed: false };
        if (args.trim === false || line.silent) return whole;
        const cut = trimClip(line.media);
        return cut.trimmed ? cut : whole;
      });
      const layout = layoutDialogue(lines.map((line, index) => ({ key: String(index), speaker: line.speaker, duration: trims[index].length / line.speed, start: line.start, silent: line.silent, interrupts: line.interrupts, leadingPause: line.leadingPause, trailingPause: line.trailingPause })), { origin, gaps: args.gaps === 'none' ? 'none' : 'natural' });
      const gainBySpeaker = new Map<string, number>();
      let levelling = '';
      let levelNote = '';
      if (args.levelSpeakers !== false && new Set(lines.filter((line) => !line.silent).map((line) => trackLabel(line.speaker))).size > 1) {
        try {
          const { measureSpeakerLevels } = await import('../../services/voiceScripted');
          const gains = matchSpeakerLevels(await measureSpeakerLevels(lines.filter((line) => !line.silent).map((line) => ({ item: line.media, speaker: line.speaker }))));
          gains.forEach((entry) => gainBySpeaker.set(entry.track, entry.gain));
          levelling = describeLevelling(gains);
          if (!gains.length) levelNote = 'The speakers could not be measured, so every line plays at full volume.';
        } catch {
          levelNote = 'The speakers could not be measured here, so every line plays at full volume.';
        }
      }
      const { placeDialogue } = await import('../../services/cueTimeline.ts');
      // A line with its own start goes exactly there, and the lines after it follow from where it ends (the layout decides that, and the track).
      const spoken = lines.map((line, index) => ({ line, placement: layout.placements[index] })).filter((entry) => !entry.line.silent);
      const result = placeDialogue(ctx, spoken.map(({ line, placement }) => ({
        media: line.media, start: placement.start, track: useTracks ? placement.track : 'Voice', length: trims[lines.indexOf(line)].length, sourceIn: trims[lines.indexOf(line)].sourceIn, speed: line.speed, volume: gainBySpeaker.get(trackLabel(line.speaker)) ?? 1,
      })));
      const cutTrims = trims.filter((trim, index) => trim.trimmed && !lines[index].silent);
      // Where the dialogue really is: a line given a start of its own (a dub) is where it was put, not where the natural layout would have had it.
      const spanStart = Math.min(...layout.placements.map((placement) => placement.start));
      const spanEnd = Math.max(...layout.placements.map((placement) => placement.end));
      return {
        placed: result.placed, tracks: result.tracks, tracksAdded: result.tracksAdded, start: spanStart, end: spanEnd,
        ...(levelling ? { levelling } : {}), ...(levelNote ? { levelNote } : {}),
        ...(cutTrims.length ? { trimmedLines: cutTrims.length, quietCutSeconds: Math.round(cutTrims.reduce((sum, trim) => sum + trim.lead + trim.trail, 0) * 1000) / 1000, trim: describeTrims(trims.filter((_, index) => !lines[index].silent)) } : {}),
        lines: layout.placements.map((placement, index) => ({ mediaId: lines[index].media.id, speaker: lines[index].speaker, track: placement.track, start: placement.start, end: placement.end, gapBefore: placement.gapBefore, why: placement.reason, placed: !placement.silent, ...(trims[index].trimmed && !lines[index].silent ? { sourceIn: trims[index].sourceIn, length: trims[index].length } : {}) })),
      };
    },
  },
  {
    name: 'voice_translate_script',
    description: 'Translates a voice-over script into another language with the text provider chosen in Settings (Gemini, a local model or a signed-in agent), and returns it as a script again: speaker names ("Ravi: …"), [pause …], [interrupt] and [[shown|spoken]] are carried over untouched and only the words are translated, line by line, so the result can go straight to voice_speak or the Voice page. mode "fit" (default) tells the model how long each line takes to say so the translation does not run long; "same" keeps the meaning only. Names listed in keep are written in the target script but not translated; glossary entries are always translated the given way. With Gemini as the text provider it spends credits and needs confirm: true. The answers of the model are kept between sessions (the same script, language, mode and provider give the same words and cost nothing again; fresh: true asks the model again for new wording). Does not change the project. After speaking, compare lengths with voice_fit_check. Language codes: ' + LANGUAGES.map((language) => language.code).join(', ') + '.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The script, one clip per line' },
        to: { type: 'string', description: 'Language code of the translation, for example "hi", "gu" or "de"' },
        mode: { type: 'string', enum: ['fit', 'same'], description: 'fit (default) or same' },
        keep: { type: 'array', items: { type: 'string' }, description: 'Names or terms to keep as names (transliterated, not translated)' },
        glossary: { type: 'array', items: { type: 'object', properties: { source: { type: 'string' }, target: { type: 'string' } }, required: ['source', 'target'] }, description: 'Terms that must always be translated this way' },
        from: { type: 'string', description: 'Language code of the script, when known (for example from voice_dub_lines)' },
        fresh: { type: 'boolean', description: 'Ask the model again even where its answer was kept, for new wording (the new answer replaces the kept one)' },
        lineSeconds: { type: 'array', items: { type: 'number' }, description: 'How long the original of each non-empty line takes to say, in order (the length of each line from voice_dub_lines); used by mode fit instead of an estimate' },
        ...CONFIRM_PROP,
      },
      required: ['text', 'to'],
    },
    handler: async (args) => {
      const text = str(args, 'text');
      const target = findLanguage(typeof args.to === 'string' ? args.to : '');
      if (!target) throw new Error(`Unknown language "${String(args.to)}". Use one of: ${LANGUAGES.map((language) => language.code).join(', ')}.`);
      const selection = getResolvedPipelineTextSelection().selection;
      if (!translationAsker) {
        const availability = getPipelineTextAvailability(selection);
        if (!availability.available) throw new Error(availability.reason || 'No text provider is ready. Choose one in Settings.');
      }
      if (isPaidTextSelection(selection)) await confirmSpending('voice_translate_script', args, 'Translating with an online text model');
      const extra = parseKeepList([...(Array.isArray(args.keep) ? args.keep : []).map(String), ...(Array.isArray(args.glossary) ? args.glossary : []).map((entry) => { const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>; return `${String(row.source ?? '')} = ${String(row.target ?? '')}`; })].join('\n'));
      const ask = translationAsker || (async (prompt: string, shape: 'lines' | 'line') => (await import('../../services/geminiService')).askVoiceTranslation(prompt, shape));
      // The model's answers of earlier sessions (not under a test's own asker, and not where the window has no database).
      const answers = !translationAsker && typeof indexedDB !== 'undefined' ? (await import('../../services/voiceAnswersApp')).translationAnswers(describePipelineTextSelection(selection)) : undefined;
      const seconds = new Map<string, number>();
      const spoken = Array.isArray(args.lineSeconds) ? args.lineSeconds : [];
      text.split(/\r\n?|\n/).filter((line) => line.trim()).forEach((line, index) => { if (typeof spoken[index] === 'number' && spoken[index] > 0) seconds.set(line.trim(), spoken[index]); });
      const result = await translateScript(text, { target, source: findLanguage(typeof args.from === 'string' ? args.from : ''), mode: args.mode === 'same' ? 'same' : 'fit', keep: extra.keep, glossary: extra.glossary, secondsFor: (raw) => seconds.get(raw.trim()), ask: (prompt) => ask(prompt, 'lines'), ...(answers ? { answers, fresh: args.fresh === true } : {}) });
      return {
        language: target.name, code: target.code, mode: args.mode === 'same' ? 'same' : 'fit',
        translatedLines: result.translatedCount, untranslatedLines: result.unanswered,
        ...(result.reused ? { answersKept: result.reused } : {}),
        text: result.text,
        notes: result.lines.flatMap((line, index) => line.notes.map((note) => ({ line: index + 1, note }))),
      };
    },
  },
  {
    name: 'voice_fit_check',
    description: 'Compares the measured length of spoken translations with the original lines they replace (read-only and free): pass pairs of Media Bin voice clips, the original and its translation. Each pair gets a verdict: fits (up to 5% longer), tight (up to 20% longer), long (will not fit) or short (under 60% of the original), with the difference in seconds. Use it after voicing a translation made with voice_translate_script, then shorten long lines and speak them again.',
    parameters: {
      type: 'object',
      properties: {
        pairs: {
          type: 'array',
          items: { type: 'object', properties: { original: { type: 'string', description: 'Media Bin id of the original clip' }, translation: { type: 'string', description: 'Media Bin id of the translated clip' } }, required: ['original', 'translation'] },
        },
      },
      required: ['pairs'],
    },
    handler: async (args, ctx) => {
      const pairs = Array.isArray(args.pairs) ? args.pairs : [];
      if (!pairs.length) throw new Error('Pass pairs: [{ original, translation }, …] of Media Bin clip ids.');
      const items = ctx.getState().mediaItems;
      const find = (id: unknown, label: string, index: number) => {
        const item = items.find((entry) => entry.id === id);
        if (!item) throw new Error(`Pair ${index + 1}: there is no media item "${String(id)}" for the ${label}.`);
        if (!(item.duration && item.duration > 0)) throw new Error(`Pair ${index + 1}: "${item.name}" has no length, so it cannot be compared.`);
        return item;
      };
      const results = pairs.map((pair, index) => {
        const entry = (pair && typeof pair === 'object' ? pair : {}) as Record<string, unknown>;
        const original = find(entry.original, 'original', index);
        const translation = find(entry.translation, 'translation', index);
        const verdict = fitVerdict(original.duration!, translation.duration!);
        return { original: original.id, translation: translation.id, originalSeconds: Math.round(original.duration! * 10) / 10, translationSeconds: Math.round(translation.duration! * 10) / 10, verdict: verdict.level, ratio: Math.round(verdict.ratio * 100) / 100, summary: verdict.label };
      });
      return { pairs: results.length, fits: results.filter((entry) => entry.verdict === 'fits').length, tight: results.filter((entry) => entry.verdict === 'tight').length, long: results.filter((entry) => entry.verdict === 'long').length, short: results.filter((entry) => entry.verdict === 'short').length, results };
    },
  },
  {
    name: 'voice_dub_lines',
    description: 'Transcribes a voice or video clip from the Media Bin with the transcription provider chosen in Settings (ElevenLabs Scribe tells who speaks, Gemini usually does not; both spend credits and need confirm: true. Whisper on this computer is free and needs no confirm, but tells nobody apart, reads English well and Hindi poorly, and places the word times on the speech instead of measuring them: use speakers "local" with it) and cuts the transcript into dub lines: each has the speaker, the start and end in seconds, the length and the words. If the clip is on the Timeline, only the part that plays is used and the times are Timeline times. Returns the lines, a script of "Name: words" lines ready for voice_translate_script (pass its lineSeconds from the lines\' seconds and from the language), and where the clip starts. Then voice_speak each translated line with placeOnTimeline: false and place them with voice_dialogue_place, giving every line its start from here, so each is said where the original was. If the user turned on key terms (Voice page, Pronunciation), the written words of the pronunciation list go with the request (the Voice page also adds the names of the project characters; this tool does not), and ElevenLabs Scribe charges 20% more for a request with key terms.',
    parameters: {
      type: 'object',
      properties: {
        mediaId: { type: 'string', description: 'Media Bin id of the audio or video clip' },
        names: { type: 'object', description: 'Names for the speakers by speaker id (the ids are in the answer of a first call), so the script reads "Ravi: …" instead of "Speaker 1: …"' },
        speakers: { type: 'string', enum: ['provider', 'local', 'auto'], description: 'Who says each word. provider (default): the speakers the transcription gave (Scribe does, Gemini usually does not). local: find the turns on this computer with the offline speaker tools (free, needs them installed) and use them instead. auto: the provider\'s when it gave any, else local when the tools are installed.' },
        speakerCount: { type: 'integer', minimum: 1, maximum: 20, description: 'With speakers local or auto: how many people speak, when you know. It makes the local finding far better; without it the count is a guess and similar voices can be merged.' },
        ...CONFIRM_PROP,
      },
      required: ['mediaId'],
    },
    handler: async (args, ctx) => {
      const mediaId = str(args, 'mediaId');
      const state = ctx.getState();
      const item = state.mediaItems.find((entry) => entry.id === mediaId);
      if (!item) throw new Error(`No media item "${mediaId}" in the Media Bin.`);
      if (item.type !== 'audio' && item.type !== 'video') throw new Error(`"${item.name}" is not an audio or video clip.`);
      if (!(await transcriptionFree())) await confirmSpending('voice_dub_lines', args, `Transcribing "${item.name}"`);
      const speakersMode = args.speakers === 'local' || args.speakers === 'auto' ? args.speakers : 'provider';
      // A local finding that cannot run is refused before anything is sent to the provider (the transcription costs credits).
      let localRunner: SpeakerRunner | null = null;
      let speakersNote: string | undefined;
      if (speakersMode === 'local') localRunner = await requireSpeakerTools();
      else if (speakersMode === 'auto') {
        const status = await (speakerRunner || realSpeakerRunner()).status().catch(() => ({ available: false, installed: false }));
        if (status.available && status.installed) localRunner = speakerRunner || realSpeakerRunner();
        else speakersNote = status.available ? 'The offline speaker tools are not installed, so speakers are as the transcription gave them.' : undefined;
      }
      const transcribe = dubTranscriber || (await import('../../services/voiceCaptions')).transcribeForDubbing;
      const result = await transcribe(item);
      let speakersFrom: 'provider' | 'local' | 'none' = result.words.some((word) => word.speakerId) ? 'provider' : 'none';
      let localTurns: Turn[] | null = null;
      if (localRunner && (speakersMode === 'local' || speakersFrom === 'none')) {
        const speakerCount = typeof args.speakerCount === 'number' && Number.isInteger(args.speakerCount) && args.speakerCount > 0 ? args.speakerCount : undefined;
        localTurns = (await localRunner.diarize(item, { speakers: speakerCount })).turns;
        result.words = labelWordsWithTurns(result.words, localTurns).words;
        speakersFrom = 'local';
        speakersNote = DIARIZE_NOTE;
      }
      const clip = state.timelineClips.find((entry) => entry.mediaId === item.id);
      const scoped = scopeToClip(result.words, clip ? { start: clip.start, sourceIn: clip.sourceIn, sourceOut: clip.sourceOut, speed: clip.speed } : null);
      const lines = segmentTranscript(scoped.words);
      if (!lines.length) throw new Error('No speech was found in the part of the clip that plays.');
      const names = (args.names && typeof args.names === 'object' ? args.names : {}) as Record<string, string>;
      const script = buildDubScript(lines, Object.fromEntries(Object.entries(names).map(([id, name]) => [id, String(name)])));
      const labels = speakerLabels(lines);
      return {
        language: languageFromCode(result.languageCode) ?? null, provider: result.provider,
        speakersFrom, ...(speakersNote ? { speakersNote } : {}),
        origin: scoped.origin, onTimeline: scoped.onTimeline,
        speakers: [...labels.entries()].map(([id, label]) => ({ id, label })),
        lines: lines.map((line, index) => ({ line: index + 1, speakerId: line.speakerId, speaker: script.slots[index].speaker, start: line.start, end: line.end, seconds: Math.round((line.end - line.start) * 10) / 10, startOnTimeline: Math.round((scoped.origin + line.start) * 1000) / 1000, text: line.text })),
        script: script.text,
      };
    },
  },
  {
    name: 'script_import_file',
    description: 'Reads a script, story or book file from disk (the desktop app; a Word .docx, a .pdf, an .epub, or a .txt, .md or .fountain file; at most 40 MB) and returns its chapters, and the text of the chapters asked for (read-only and free). Chapters are found from the headings of a Word file or an EPUB, and from lines like "Chapter 3", "Part One", "Prologue" or "अध्याय 2". Without chapters, a file of up to 8000 words comes back whole and a longer one comes back as the list of chapters only: choose some and call again with chapters (1-based numbers). The text keeps paragraphs as blank-line separated blocks, and a chapter starts with its title. Pass it to scriptflow_split, voice_script_check or voice_speak. A PDF is read as prose (lines joined, page numbers and running headers dropped); a scan with no text is refused. Returns name, kind, title, author, words, chapters [{ n, title, words }], notes, and text with textChars and truncated (the text is cut at a paragraph at maxChars, default 60000).',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Full path of the file on this computer, for example D:\\books\\story.epub' },
        chapters: { type: 'array', items: { type: 'integer', minimum: 1 }, description: 'Which chapters to return the text of, by number (from a first call without it)' },
        maxChars: { type: 'integer', minimum: 1000, maximum: 400000, description: 'The most text to return (default 60000)' },
        ocr: { type: 'boolean', description: 'A PDF that is a scan (its pages are pictures, so it has no text) is read with the offline OCR on this computer: English, Hindi and Gujarati, about 1 to 3 seconds a page. The OCR languages must be installed: an agent cannot install them, so ask the user to import such a PDF once with the Import button of ScriptFlow or the Voice page, which offers to install them. Default false.' },
      },
      required: ['path'],
    },
    handler: async (args) => {
      const filePath = str(args, 'path');
      const { chaptersToText, countWords, limitScriptText } = await import('../../services/scriptImport.ts');
      const script = await (scriptFileReader || readScriptFileAtPath)(filePath, { ocr: args.ocr === true });
      const wanted = Array.isArray(args.chapters) ? args.chapters.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= script.chapters.length).map((n) => n - 1) : [];
      if (Array.isArray(args.chapters) && args.chapters.length && !wanted.length) throw new Error(`There are ${script.chapters.length} chapters; pass numbers from 1 to ${script.chapters.length}.`);
      const whole = !wanted.length && script.words <= 8000;
      const base = {
        name: script.name, kind: script.kind, ...(script.title ? { title: script.title } : {}), ...(script.author ? { author: script.author } : {}), words: script.words,
        chapters: script.chapters.map((chapter, index) => ({ n: index + 1, title: chapter.title, words: chapter.words })), notes: script.notes,
      };
      if (!wanted.length && !whole) {
        return { ...base, message: `This is ${script.words} words in ${script.chapters.length} chapters. Call again with chapters, for example [1, 2], to get the text of some of them.` };
      }
      const maxChars = typeof args.maxChars === 'number' && Number.isFinite(args.maxChars) ? Math.max(1000, Math.min(400000, Math.round(args.maxChars))) : 60000;
      const limited = limitScriptText(chaptersToText(script.chapters, wanted.length ? wanted : null), maxChars);
      return { ...base, text: limited.text, textChars: limited.text.length, textWords: countWords(limited.text), truncated: limited.cut > 0, ...(limited.cut ? { cutChars: limited.cut } : {}) };
    },
  },
  {
    name: 'voice_check_drift',
    description: 'Checks whether voice clips from the Media Bin still sound like the same voice (read-only, free and offline; needs the speaker tools installed on the Voice page, which an agent cannot do). Each clip is turned into a fingerprint of the speaker (from the part where it speaks, at most 20 s) and compared with a reference: referenceMediaId when given, else the clip that is most like the others of its group. A group is the voice or speaker the clips should share: pass groups as { mediaId: "Ravi", … }; clips without a group are one group. Returns for each clip the similarity to the reference (0 to 1), a verdict (same voice from 0.9, check between 0.8 and 0.9, different voice under 0.8, too short under 1.5 s of speech, nothing to compare when a voice has one clip), and notes, plus a summary. ' + DRIFT_NOTE,
    parameters: {
      type: 'object',
      properties: {
        mediaIds: { type: 'array', items: { type: 'string' }, description: 'Media Bin ids of the voice clips to check (2 to 40)' },
        groups: { type: 'object', description: 'Whose voice each clip should have, by media id: { "clip-1": "Ravi", "clip-2": "Ravi", "clip-3": "Maya" }. Clips of one group are compared with each other.' },
        referenceMediaId: { type: 'string', description: 'A clip every other clip is compared with (for example the character\'s locked sample or the original recording), instead of the group\'s own most typical clip. It need not be among mediaIds' },
        character: { type: 'string', description: 'A character with a reference voice (voice_character_reference_set): every clip is compared with that reference. Without it, a group named like a character that has a reference voice is compared with that reference anyway, and one clip is then enough.' },
      },
      required: ['mediaIds'],
    },
    handler: async (args, ctx) => {
      const ids = Array.isArray(args.mediaIds) ? args.mediaIds.map((id) => String(id)) : [];
      const referenceId = typeof args.referenceMediaId === 'string' && args.referenceMediaId.trim() ? args.referenceMediaId.trim() : undefined;
      // A reference that is not among the clips to check is fingerprinted too, and only compared with.
      const extraReference = referenceId !== undefined && !ids.includes(referenceId);
      const items = ctx.getState().mediaItems;
      const groups = (args.groups && typeof args.groups === 'object' ? args.groups : {}) as Record<string, unknown>;
      // Reference voices of characters: the one asked for compares every clip; else a group named like a character that has one is compared with it.
      const characters = (getExtra(ctx, 'references') ?? []) as ReferenceItem[];
      const groupNames = [...new Set(ids.map((id) => (typeof groups[id] === 'string' ? String(groups[id]) : '')))];
      let characterReferences = referenceVoicesForGroups(groupNames, characters);
      const characterAsked = typeof args.character === 'string' ? args.character.trim() : '';
      if (characterAsked) {
        const character = findCharacter(characters, characterAsked);
        if (!character) throw new Error('There is no character "' + characterAsked + '" in the project (see voice_characters_list).');
        const kept = character.voiceProfile?.reference;
        if (!kept) throw new Error(character.name + ' has no reference voice yet: keep one with voice_character_reference_set.');
        characterReferences = Object.fromEntries(groupNames.map((name) => [name, { name: character.name, embedding: kept.embedding }]));
      }
      const hasCharacterReference = Object.keys(characterReferences).length > 0;
      if (ids.length + (extraReference ? 1 : 0) < (hasCharacterReference ? 1 : 2)) throw new Error('Pass mediaIds: at least two voice clips to compare (or one clip and a referenceMediaId, or one clip of a character that has a reference voice).');
      if (ids.length > 40) throw new Error('At most 40 clips at a time.');
      const clips = (extraReference ? [...ids, referenceId as string] : ids).map((id) => {
        const item = items.find((entry) => entry.id === id);
        if (!item) throw new Error(`No media item "${id}" in the Media Bin.`);
        if (item.type !== 'audio' && item.type !== 'video') throw new Error(`"${item.name}" is not an audio or video clip.`);
        return { id, name: item.name, group: typeof groups[id] === 'string' ? String(groups[id]) : null, item };
      });
      const runner = await requireSpeakerTools();
      const result = await runner.check(clips, { referenceId, ...(hasCharacterReference ? { references: characterReferences } : {}) });
      return {
        summary: result.summary, ...(result.referenceMissing ? { referenceProblem: result.referenceMissing } : {}),
        rows: result.rows.filter((row) => !(extraReference && row.id === referenceId)).map((row) => ({ mediaId: row.id, name: row.name, group: row.group || null, seconds: row.seconds, similarity: row.similarity, verdict: row.verdict, isReference: row.isReference, ...(row.note ? { note: row.note } : {}) })),
        groups: result.groups, note: DRIFT_NOTE,
      };
    },
  },
  {
    name: 'voice_diarize',
    description: 'Finds who speaks when in a voice or video clip from the Media Bin, on this computer (read-only, free and offline; needs the speaker tools installed on the Voice page, which an agent cannot do). Returns the turns: each has start and end in seconds of the clip and a speaker number, with how long each speaker speaks. It finds the turns from the sound alone, so it works for any language and needs no transcription. ' + DIARIZE_NOTE + ' A recording of up to 20 minutes is analysed at once, in about a fifth of its length on a computer like a laptop. Use speakers to say how many people speak when you know. For a dub, voice_dub_lines with speakers: "local" does this and puts the result on the transcript.',
    parameters: {
      type: 'object',
      properties: {
        mediaId: { type: 'string', description: 'Media Bin id of the audio or video clip' },
        speakers: { type: 'integer', minimum: 1, maximum: 20, description: 'How many people speak, when you know (strongly recommended)' },
        threshold: { type: 'number', minimum: 0.1, maximum: 0.9, description: 'Without speakers: how alike two voices may sound and still be one person (default 0.5; higher merges more)' },
        from: { type: 'number', minimum: 0, description: 'Only analyse from this second of the clip' },
        to: { type: 'number', minimum: 0, description: 'Only analyse up to this second of the clip' },
      },
      required: ['mediaId'],
    },
    handler: async (args, ctx) => {
      const mediaId = str(args, 'mediaId');
      const item = ctx.getState().mediaItems.find((entry) => entry.id === mediaId);
      if (!item) throw new Error(`No media item "${mediaId}" in the Media Bin.`);
      if (item.type !== 'audio' && item.type !== 'video') throw new Error(`"${item.name}" is not an audio or video clip.`);
      const runner = await requireSpeakerTools();
      const options = {
        ...(typeof args.speakers === 'number' && Number.isInteger(args.speakers) && args.speakers > 0 ? { speakers: args.speakers } : {}),
        ...(typeof args.threshold === 'number' && Number.isFinite(args.threshold) ? { threshold: args.threshold } : {}),
        ...(typeof args.from === 'number' && Number.isFinite(args.from) && args.from >= 0 ? { from: args.from } : {}),
        ...(typeof args.to === 'number' && Number.isFinite(args.to) && args.to > 0 ? { to: args.to } : {}),
      };
      const found = await runner.diarize(item, options);
      const summary = summarizeTurns(found.turns);
      return {
        speakers: found.speakers, seconds: Math.round(found.seconds * 10) / 10, workSeconds: Math.round(found.workMs / 100) / 10,
        summary: describeTurns(found.turns),
        ...(options.speakers && found.speakers !== options.speakers ? { askedNote: `You said ${options.speakers} speakers and ${found.speakers} ${found.speakers === 1 ? 'was' : 'were'} found: the voices were too alike for the model to tell apart, or one person only speaks over the others.` } : {}),
        ...(found.speakers === 1 && found.seconds >= 20 && !options.speakers ? { hint: 'Only one speaker was found. If more people speak, pass speakers with how many (best), or a lower threshold such as 0.25: voices that sound alike are merged at the default.' } : {}),
        perSpeaker: summary.map((entry) => ({ speaker: entry.label, speakerId: speakerIdOf(entry.speaker), seconds: entry.seconds, turns: entry.turns, firstAt: Math.round(entry.first * 10) / 10 })),
        turns: found.turns.map((turn) => ({ start: Math.round(turn.start * 100) / 100, end: Math.round(turn.end * 100) / 100, speaker: speakerName(turn.speaker), speakerId: speakerIdOf(turn.speaker) })),
        note: DIARIZE_NOTE,
      };
    },
  },
  {
    name: 'voice_duck_original',
    description: 'Sets the sound of an original clip on the Timeline for a dub: "lower" (default) dips its volume to ' + Math.round(DUCK.level * 100) + '% under each dub line (windows start/end in Timeline seconds, for example the lines returned by voice_dialogue_place), with a short ramp down before and up after, and one dip for lines that are close together; "mute" sets its volume to 0; "keep" takes the dips made here out again. It lowers music and effects together with the original voice (separating them is sound_stems_separate, which spends credits). Volume keyframes the clip already has are never replaced. Pass clipId (a Timeline clip) or mediaId (every Timeline clip of that media item).',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        clipId: { type: 'string', description: 'Timeline clip id' },
        mediaId: { type: 'string', description: 'Media Bin id: every Timeline clip of it is changed' },
        mode: { type: 'string', enum: ['lower', 'mute', 'keep'], description: 'lower (default), mute or keep' },
        lines: { type: 'array', items: { type: 'object', properties: { start: { type: 'number' }, end: { type: 'number' } }, required: ['start', 'end'] }, description: 'Where the dub is said, in Timeline seconds (needed for lower)' },
      },
    },
    handler: async (args, ctx) => {
      const state = ctx.getState();
      const mode = (['lower', 'mute', 'keep'] as const).includes(args.mode as OriginalSoundMode) ? args.mode as OriginalSoundMode : 'lower';
      const targets = state.timelineClips.filter((clip) => (typeof args.clipId === 'string' ? clip.id === args.clipId : typeof args.mediaId === 'string' ? clip.mediaId === args.mediaId : false));
      if (!targets.length) throw new Error('Pass clipId or mediaId of a clip that is on the Timeline.');
      const rows = Array.isArray(args.lines) ? args.lines : [];
      const windows = rows.map((row) => { const entry = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>; return { start: Number(entry.start), end: Number(entry.end) }; }).filter((window) => Number.isFinite(window.start) && Number.isFinite(window.end) && window.end > window.start);
      if (mode === 'lower' && !windows.length) throw new Error('Pass lines: [{ start, end }, …] in Timeline seconds, where the dub is said.');
      const ids = new Set(targets.map((clip) => clip.id));
      const notes: string[] = [];
      ctx.actions.setTimelineClips(state.timelineClips.map((clip) => { if (!ids.has(clip.id)) return clip; const result = applyOriginalSound(clip, mode, windows); if (result.note && !notes.includes(result.note)) notes.push(result.note); return result.clip; }));
      return { clips: targets.map((clip) => clip.id), mode, windows: windows.length, notes };
    },
  },
  {
    name: 'voice_subtitles_at',
    description: 'Makes one subtitle file from voice clips placed at given times, for example a dub: each line\'s words are moved to where the clip starts (use the original clip\'s own time to get subtitles for the original video, or Timeline seconds for the cut). The words come from the clip\'s own word times (Edge voices), are placed on the speech found in its sound (source "sound"), or are estimated from its text and length (the answer says which). Returns SRT, WebVTT, @remotion/captions JSON or word timings. Read-only and free.',
    parameters: {
      type: 'object',
      properties: {
        lines: {
          type: 'array',
          items: { type: 'object', properties: { mediaId: { type: 'string' }, start: { type: 'number', minimum: 0 }, text: { type: 'string', description: 'Written text (default: the text the clip was made from)' }, speaker: { type: 'string' }, speed: { type: 'number', minimum: 0.5, maximum: 2, description: 'The speed the clip is placed at (see voice_dub_fit): its words come that much sooner after its start. Default 1.' }, sourceIn: { type: 'number', minimum: 0, description: 'Seconds of the clip cut from its start when it was placed (the sourceIn voice_dialogue_place returned for the line). Default: found the same way voice_dialogue_place finds it, unless trim is false.' } }, required: ['mediaId', 'start'] },
        },
        format: { type: 'string', enum: CAPTION_FORMATS.map((entry) => entry.id), description: CAPTION_FORMAT_HELP },
        speakerLabels: { type: 'boolean', description: 'Put the speaker names in the file (default false); in ass: a colour for each speaker' },
        trim: { type: 'boolean', description: 'The clips were placed with their quiet start cut (voice_dialogue_place with trim, the default), so each line\'s words come sooner after its start by the quiet that was cut (default true). Pass false for clips placed whole.' },
        ...ASS_PROPS,
      },
      required: ['lines'],
    },
    handler: async (args, ctx) => {
      const rows = Array.isArray(args.lines) ? args.lines : [];
      if (!rows.length) throw new Error('Pass lines: [{ mediaId, start }, …].');
      const items = ctx.getState().mediaItems;
      const clips = rows.map((row, index) => {
        const entry = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
        const item = items.find((candidate) => candidate.id === entry.mediaId);
        if (!item) throw new Error(`Line ${index + 1}: there is no media item "${String(entry.mediaId)}" in the Media Bin.`);
        if (item.type !== 'audio') throw new Error(`Line ${index + 1}: "${item.name}" is not an audio clip.`);
        const text = typeof entry.text === 'string' && entry.text.trim() ? entry.text : String(item.prompt || '');
        if (!text.trim()) throw new Error(`Line ${index + 1}: "${item.name}" has no saved text. Pass the written text in "text".`);
        if (typeof entry.start !== 'number' || !Number.isFinite(entry.start) || !(entry.start >= 0)) throw new Error(`Line ${index + 1}: pass its start in seconds.`);
        return {
          text, start: entry.start, speaker: typeof entry.speaker === 'string' && entry.speaker.trim() ? entry.speaker.trim() : null, item,
          speed: typeof entry.speed === 'number' && Number.isFinite(entry.speed) && entry.speed >= 0.5 && entry.speed <= 2 ? entry.speed : 1,
          // A clip placed with its quiet start cut begins that far into its media (the same rule as voice_dialogue_place).
          sourceIn: typeof entry.sourceIn === 'number' && Number.isFinite(entry.sourceIn) && entry.sourceIn >= 0 ? entry.sourceIn : args.trim === false ? 0 : trimClip(item).sourceIn,
        };
      });
      const format = (CAPTION_FORMATS.some((entry) => entry.id === args.format) ? args.format : 'srt') as CaptionFormat;
      const file = captionsAtTimes(clips, format, 'dub-subtitles', { speakerLabels: args.speakerLabels === true, ...assLook(args) });
      return { format, filename: file.filename, source: file.source, timing: describeTimingSource(file.source), lines: clips.length, words: file.words, content: file.content };
    },
  },
  {
    name: 'voice_dub_fit',
    description: 'Plans how each voiced dub line fits the time of its original line (read-only and free). Give each line its slot (start and end in seconds in the original clip, from voice_dub_lines) and how long the voiced line is. mode "gap" (default) lets a line that runs over use the quiet before the next original line, which changes nothing in the audio; "speed" also speeds the line up by as little as it takes, never above maxSpeed (default 1.15), with the pitch kept when exported; "leave" only measures. Returns for each line: speed (pass it as speed to voice_dialogue_place and voice_subtitles_at, so the clip plays at it and its subtitles follow), its length on the Timeline, where it ends, how much quiet it uses, a verdict (fits, tight, long) and how far it still runs over. A line that is still long at the top speed is better shortened (voice_translate_script with mode fit, or a shorter wording) than sped up further.',
    parameters: {
      type: 'object',
      properties: {
        lines: {
          type: 'array',
          description: 'The dub lines in the order of the original',
          items: {
            type: 'object',
            properties: {
              start: { type: 'number', minimum: 0, description: 'Where the original line starts, seconds in the original clip' },
              end: { type: 'number', minimum: 0, description: 'Where it ends' },
              seconds: { type: 'number', minimum: 0, description: 'How long the voiced line is (the duration of its clip)' },
              speaker: { type: 'string' },
            },
            required: ['start', 'end', 'seconds'],
          },
        },
        mode: { type: 'string', enum: ['leave', 'gap', 'speed'], description: 'gap (default), speed or leave' },
        maxSpeed: { type: 'number', minimum: 1, maximum: 2, description: 'The fastest a line may be played (default 1.15)' },
        origin: { type: 'number', minimum: 0, description: 'Timeline seconds of the original clip\'s start (default 0): the starts in the answer are Timeline seconds' },
      },
      required: ['lines'],
    },
    handler: async (args) => {
      const rows = Array.isArray(args.lines) ? args.lines : [];
      if (!rows.length) throw new Error('Pass the lines: [{ start, end, seconds }, …].');
      if (rows.length > 2000) throw new Error('At most 2000 lines at a time.');
      const { DUB_FIT, planDubPlacements } = await import('../../services/voiceDub.ts');
      const mode = args.mode === 'leave' || args.mode === 'speed' ? args.mode : 'gap';
      const maxSpeed = typeof args.maxSpeed === 'number' && Number.isFinite(args.maxSpeed) ? Math.min(2, Math.max(1, args.maxSpeed)) : DUB_FIT.maxSpeed;
      const number = (value: unknown, index: number, key: string) => {
        if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`Line ${index + 1}: "${key}" must be a number of seconds, 0 or more.`);
        return value;
      };
      const entries = rows.map((row, index) => {
        const entry = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
        const slot = { lineIndex: index, start: number(entry.start, index, 'start'), end: number(entry.end, index, 'end'), speaker: typeof entry.speaker === 'string' && entry.speaker.trim() ? entry.speaker.trim() : null, source: '' };
        return { slot, speaker: slot.speaker, clipSeconds: number(entry.seconds, index, 'seconds') };
      });
      const origin = typeof args.origin === 'number' && Number.isFinite(args.origin) && args.origin >= 0 ? args.origin : 0;
      const plan = planDubPlacements(entries, origin, { mode, maxSpeed, allSlots: entries.map((entry) => entry.slot) });
      return {
        mode, maxSpeed,
        sped: plan.filter((placement) => placement.speed > 1).length,
        stillLong: plan.filter((placement) => placement.fit.level === 'long').length,
        lines: plan.map((placement, index) => ({
          line: index + 1, start: placement.start, end: placement.end, speed: placement.speed, timelineSeconds: placement.timelineSeconds,
          usedQuiet: placement.usedRoom, overBy: placement.overBy, verdict: placement.fit.level, label: placement.fit.label,
        })),
      };
    },
  },
  {
    name: 'voice_self_test',
    description: 'Tries the voice engines that are set up: each one speaks one short line (the sample sentence of the language) and what comes back is measured, so you know whether an engine really works here and whether it sounds sane without listening. Returns for each engine: working, to check or failed (with the engine\'s own error), how long it took, how long the audio is, its sample rate, where the speech starts and stops, the peak and voice level, how much is clipped, whether the voice gave word times, and problems in plain sentences (silence, a very short or very long speech for the words, clipping, very quiet, a low sample rate). With hearBack the clip is also played back to the transcription chosen in Settings and what it hears is compared with the line (heard 90% or more is fine). An engine that is not set up is reported as not tried with the reason, and nothing is called. Engines that use credits (Azure, Gemini, ElevenLabs, MiniMax, a server outside the network) and hearBack need confirm: true; Edge, Windows voices, the offline local voices and a server on your own side are free. Windows voices are always tried in English; the local voices in English or Hindi (a language they do not speak is skipped). ElevenLabs is tried with elevenLabsVoiceId, which it needs. A measurement is not a judgement of quality: say so, and let the user listen before trusting a voice. Returns report, a text to paste.',
    parameters: {
      type: 'object',
      properties: {
        engines: { type: 'array', items: { type: 'string', enum: [...TEST_ENGINES] }, description: 'Which engines to try (default: every engine that is set up)' },
        language: { type: 'string', enum: TEST_LANGUAGES.map((entry) => entry.code), description: 'The language of the test line: en (default), hi or gu. Edge and Azure use a voice of that language; the others read the line in it.' },
        hearBack: { type: 'boolean', description: 'Also play each clip back to the transcription chosen in Settings (default false; one more request each, may use credits)' },
        elevenLabsVoiceId: { type: 'string', description: 'The ElevenLabs voice id to try (ElevenLabs is not tried without one)' },
        ...CONFIRM_PROP,
      },
    },
    handler: async (args) => {
      const runner = selfTestRunner || (await import('../../services/voiceSelfTestRun')).appSelfTestRunner;
      const language = TEST_LANGUAGES.some((entry) => entry.code === args.language) ? String(args.language) : 'en';
      const hearBack = args.hearBack === true;
      const probes = runner.probe();
      const asked = (Array.isArray(args.engines) ? args.engines : []).filter((engine): engine is TestEngineId => (TEST_ENGINES as readonly string[]).includes(engine as string));
      const chosen = asked.length ? [...new Set(asked)] : probes.filter((probe) => probe.ready).map((probe) => probe.engine);
      const probeOf = (engine: TestEngineId) => probes.find((probe) => probe.engine === engine);
      const ready = chosen.filter((engine) => probeOf(engine)?.ready);
      const spending = ready.filter((engine) => probeOf(engine)?.paid);
      if (spending.length || (hearBack && ready.length)) {
        await confirmSpending('voice_self_test', args, `${spending.length ? `A self-test with ${spending.map((engine) => TEST_ENGINE_LABELS[engine]).join(', ')} (one short line each)` : 'Playing the test clips back to the transcription'}${hearBack && spending.length ? ', each played back to the transcription' : ''}`);
      }
      const voice = typeof args.elevenLabsVoiceId === 'string' ? args.elevenLabsVoiceId.trim() : '';
      const page: PageVoice = voice ? { engine: 'elevenlabs', voice } : { engine: '', voice: '' };
      const results = ready.length ? await runner.run(ready, language, hearBack, page) : [];
      const skipped: EngineTestResult[] = chosen.filter((engine) => !ready.includes(engine)).map((engine) => ({
        engine, label: TEST_ENGINE_LABELS[engine], voice: '', language, text: testLineFor(language), verdict: 'skipped', note: probeOf(engine)?.why || 'Not set up.', problems: [],
      }));
      const all = [...results, ...skipped].sort((a, b) => TEST_ENGINES.indexOf(a.engine) - TEST_ENGINES.indexOf(b.engine));
      const count = (verdict: EngineTestResult['verdict']) => all.filter((result) => result.verdict === verdict).length;
      return {
        language, hearBack, working: count('working'), toCheck: count('check'), failed: count('failed'), notTried: count('skipped'),
        results: all, summary: all.map(describeResult), report: formatReport(all, { language, hearBack, when: new Date().toISOString() }),
      };
    },
  },
  {
    name: 'voice_account',
    description: 'Asks ElevenLabs about the account whose key is set in Settings (free, it uses no credits): the plan, how many characters are used and left in this period and when they reset, whether the plan may go past the limit, how many voice slots are used and free, and whether it includes making a voice from samples. With characters it also says whether that many characters fit in what is left; with clone: true it says whether making a voice from samples is likely to be refused (the plan does not include it, or every voice slot is used). The numbers are what the account reports now: ElevenLabs can count a character as more or less than one for some models, so treat it as a guide, not a promise. Use it before an expensive batch. Returns facts, a summary sentence, and advice (characters, clone) when asked.',
    parameters: {
      type: 'object',
      properties: {
        characters: { type: 'number', description: 'How many characters are about to be sent to ElevenLabs (to say whether they fit)' },
        clone: { type: 'boolean', description: 'Also say whether making a voice from samples is likely to be refused' },
      },
    },
    handler: async (args) => {
      const key = typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem('elevenlabs_api_key') || '' : '';
      let facts;
      try {
        facts = accountReader ? await accountReader(key) : await fetchAccount();
      } catch (error) {
        throw new Error(error instanceof Error ? error.message : String(error));
      }
      const wanted = typeof args.characters === 'number' && Number.isFinite(args.characters) && args.characters >= 0 ? args.characters : null;
      return {
        facts,
        summary: describeAccount(facts),
        ...(wanted !== null ? { characters: { asked: Math.round(wanted), ...charactersAdvice(facts, wanted) } } : {}),
        ...(args.clone === true ? { clone: cloneAdvice(facts) ?? 'Nothing in the account says a voice cannot be made from samples now.' } : {}),
        notes: accountNotes(facts),
      };
    },
  },
  {
    name: 'voice_characters_list',
    description: 'Lists the characters of the open project and the voice each is locked to (read-only and free): for every character its id and name, whether a voice is locked, the voice in words (engine and voice name, "cloned voice" or "designed voice"; never a voice id or a key), whether it was cloned, the consent recorded for it, and why it cannot be used when it cannot (an ElevenLabs clone that waits for verification). Use the names with voice_speak (character) and voice_character_voice_set.',
    parameters: { type: 'object', properties: {} },
    handler: async (_args, ctx) => {
      const references = (getExtra(ctx, 'references') ?? []) as ReferenceItem[];
      const voices = summarizeVoices(references);
      return { characters: voices.length, locked: voices.filter((entry) => entry.locked).length, voices };
    },
  },
  {
    name: 'voice_character_voice_set',
    description: 'Locks an existing voice to a character of the project, or unlocks it (clear: true): the character then speaks with it wherever a script names them (Voice page, dialogue) and with voice_speak character. It only binds a voice that already exists: it never clones a voice, never designs one and never records consent (a clone or a design made in Character voices keeps its record when the same voice is locked again here, and loses it when another voice is locked). The engine is one of edge, azure, windows, local, gemini, elevenlabs, minimax or custom; voice is the voice name or id (an ElevenLabs voice needs its id); rate, pitch and volume are the Voice page changes (speed -50 to 100 %, pitch -50 to 50 Hz, volume -50 to 50 %) and model the ElevenLabs speech model. Nothing is spoken and nothing costs credits. Returns the character and the voice in words.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        character: { type: 'string', description: 'The character: its name as in the project (or the first word of it when only one character starts with it) or its id' },
        engine: { type: 'string', enum: [...ENGINES], description: 'The engine of the voice (not needed with clear)' },
        voice: { type: 'string', description: 'The voice name or id. Default: the Voice page default of the engine, for the engines that have one.' },
        rate: { type: 'number', minimum: -50, maximum: 100, description: 'Speed change in percent (default 0)' },
        pitch: { type: 'number', minimum: -50, maximum: 50, description: 'Pitch change in Hz (default 0)' },
        volume: { type: 'number', minimum: -50, maximum: 50, description: 'Volume change in percent (default 0)' },
        model: { type: 'string', description: 'ElevenLabs only: the speech model id (default: the account default)' },
        clear: { type: 'boolean', description: 'Unlock the character\'s voice instead' },
      },
      required: ['character'],
    },
    handler: async (args, ctx) => {
      const references = (getExtra(ctx, 'references') ?? []) as ReferenceItem[];
      const asked = str(args, 'character');
      const character = findCharacter(references, asked);
      if (!character) {
        const names = references.filter((entry) => !entry.type || entry.type === 'character').map((entry) => entry.name);
        throw new Error(`There is no single character "${asked}" in the project${names.length ? ` (the characters: ${names.join(', ')})` : ' (it has no characters yet)'}.`);
      }
      if (args.clear === true) {
        if (!character.voiceProfile) return { character: character.name, locked: false, note: 'It had no locked voice.' };
        setExtra(ctx, 'references', references.map((entry) => (entry.id === character.id ? { ...entry, voiceProfile: undefined } : entry)));
        return { character: character.name, locked: false, note: 'The locked voice was removed.' };
      }
      const engine = typeof args.engine === 'string' ? args.engine : '';
      if (!(VOICE_PROFILE_ENGINES as readonly string[]).includes(engine)) throw new Error(`Pass the engine: one of ${VOICE_PROFILE_ENGINES.join(', ')}.`);
      const voiceId = typeof args.voice === 'string' && args.voice.trim() ? args.voice.trim() : DEFAULT_VOICES[engine as typeof ENGINES[number]];
      const number = (key: string) => (typeof args[key] === 'number' && Number.isFinite(args[key]) ? args[key] as number : 0);
      const previous = character.voiceProfile;
      const same = Boolean(previous && previous.engine === engine && previous.voice === voiceId);
      const made = lockVoice(
        { engine, voice: voiceId, rate: number('rate'), pitch: number('pitch'), volume: number('volume'), ...(engine === 'elevenlabs' && typeof args.model === 'string' && args.model.trim() ? { model: args.model.trim() } : {}) },
        // The record of a clone or a design belongs to its voice: it stays with that voice and with no other.
        { ...(same && previous ? { clone: previous.clone, design: previous.design, consent: previous.consent } : {}), ...(previous?.reference ? { reference: previous.reference } : {}) },
      );
      const profile = sanitizeProfile(made);
      if (!profile) throw new Error('That voice could not be locked: check the engine and the voice.');
      const why = profileUnusableReason(profile);
      if (why) throw new Error(why);
      setExtra(ctx, 'references', references.map((entry) => (entry.id === character.id ? { ...entry, voiceProfile: profile } : entry)));
      return { character: character.name, locked: true, voice: describeProfile(profile), ...(same ? { note: 'The same voice as before: its clone or design record was kept.' } : previous ? { note: 'The earlier voice was replaced.' } : {}) };
    },
  },
  {
    name: 'voice_character_reference_set',
    description: 'Keeps the voice of a clip from the Media Bin as the reference voice of a character that has a locked voice (or takes the reference away with clear: true), on this computer (free and offline; needs the speaker tools installed on the Voice page, which an agent cannot do). Only the fingerprint of the voice is kept with the character (512 numbers), never the clip. Afterwards voice_speak with that character compares every new line with it, and a line that sounds like a different voice is added to the Media Bin but not placed on the Timeline (the result says needsYou: stop and ask the user); voice_check_drift compares clips with it. The clip needs at least 3 s of speech. ' + REFERENCE_NOTE,
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        character: { type: 'string', description: 'The character: its name as in the project (or the first word of it when only one character starts with it) or its id. It needs a locked voice (voice_character_voice_set).' },
        mediaId: { type: 'string', description: 'Media Bin id of a clip with the character speaking the way they should (not needed with clear)' },
        label: { type: 'string', description: 'Where the reference comes from, for people (default: the clip\'s name)' },
        clear: { type: 'boolean', description: 'Take the reference away instead' },
      },
      required: ['character'],
    },
    handler: async (args, ctx) => {
      const references = (getExtra(ctx, 'references') ?? []) as ReferenceItem[];
      const asked = str(args, 'character');
      const character = findCharacter(references, asked);
      if (!character) throw new Error('There is no single character "' + asked + '" in the project (see voice_characters_list).');
      const profile = character.voiceProfile;
      if (!profile) throw new Error(character.name + ' has no locked voice yet: lock one with voice_character_voice_set first; the reference belongs to the locked voice.');
      if (args.clear === true) {
        if (!profile.reference) return { character: character.name, hasReference: false, note: 'It had no reference voice.' };
        setExtra(ctx, 'references', references.map((entry) => (entry.id === character.id ? { ...entry, voiceProfile: withReference(profile, null) } : entry)));
        return { character: character.name, hasReference: false, note: 'The reference voice was removed.' };
      }
      const mediaId = str(args, 'mediaId');
      const item = ctx.getState().mediaItems.find((entry) => entry.id === mediaId);
      if (!item) throw new Error('No media item "' + mediaId + '" in the Media Bin.');
      if (item.type !== 'audio' && item.type !== 'video') throw new Error('"' + item.name + '" is not an audio or video clip.');
      const runner = await requireSpeakerTools();
      const label = typeof args.label === 'string' && args.label.trim() ? args.label.trim() : item.name;
      const made = await runner.fingerprint(item, label);
      const kept = 'reference' in made ? made.reference : null;
      if (!kept) throw new Error('message' in made ? made.message : 'The reference could not be made.');
      setExtra(ctx, 'references', references.map((entry) => (entry.id === character.id ? { ...entry, voiceProfile: withReference(profile, kept) } : entry)));
      return { character: character.name, hasReference: true, reference: describeReference(kept), ...(profile.reference ? { note: 'The earlier reference was replaced.' } : {}) };
    },
  },
  {
    name: 'voice_direct_line',
    description: 'Turns a direction in plain words into the mood and speed of script lines, and returns the script with them written in (read-only: no clip is made and nothing is saved). "angrier, a bit faster" on "Ravi: Get out." gives "Ravi: [mood: very angry] [speed: 1.15] Get out." (a mood written after the speaker\'s name stays there: "Ravi (angry): …" becomes "Ravi (very angry): …"). The words are read by a small fixed grammar, with no model: moods (sad, angry, whispering…), strength (very, a bit, slightly), comparatives (angrier, calmer, softer, louder), more and less, speed (faster, a bit slower, 20% faster, 1.2x, speed 1.3, normal speed) and neutral. The note is read against what each line says now, so "angrier" on an angry line is "very angry" and "less angry" is "slightly angry". Lines with no words (a pause) are left alone; the lines argument limits it to some lines, and speaker directs every line of one speaker (their own lines and the unnamed lines that go on after them). The note may be in Hindi or Gujarati (बहुत उदास, ખૂબ ગુસ્સામાં): the words for moods, speed and strength are turned into the English ones first. Words that are not understood come back in unknown; with useProvider: true and nothing understood, the text provider chosen in Settings is asked what the note means (only the note and the first line\'s current mood and speed are sent, never the line; Gemini needs confirm: true) and its answer is kept to the moods and speeds the editor knows. Returns text, changed, understood, unknown and per line: before, after and the new line.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The script, one clip per line' },
        direction: { type: 'string', description: 'What the lines should sound like, in plain words: "angrier", "a bit faster", "sad and slow", "20% faster", "neutral"' },
        lines: { type: 'array', items: { type: 'integer', minimum: 1 }, description: 'Line numbers (from 1) to direct; default: every line' },
        speaker: { type: 'string', description: 'Direct every line of this speaker (the name as written in the script) instead of the lines; with lines, only those of the lines that this speaker says' },
        useProvider: { type: 'boolean', description: 'When the words are not understood, ask the text provider chosen in Settings (default false)' },
        ...CONFIRM_PROP,
      },
      required: ['text', 'direction'],
    },
    handler: async (args) => {
      const text = str(args, 'text');
      const note = str(args, 'direction');
      const count = text.split(/\r\n?|\n/).length;
      let wanted = Array.isArray(args.lines)
        ? [...new Set(args.lines.filter((entry): entry is number => typeof entry === 'number' && Number.isInteger(entry) && entry >= 1 && entry <= count).map((entry) => entry - 1))]
        : Array.from({ length: count }, (_, index) => index);
      if (!wanted.length) throw new Error(`Pass line numbers between 1 and ${count}, or leave lines out to direct every line.`);
      const speaker = typeof args.speaker === 'string' ? args.speaker.trim() : '';
      if (speaker) {
        const theirs = new Set(linesOfSpeaker(text, speaker));
        if (!theirs.size) throw new Error(`No line of the speaker "${speaker}" in the script.`);
        wanted = wanted.filter((index) => theirs.has(index));
        if (!wanted.length) throw new Error(`None of those lines is said by "${speaker}".`);
      }
      let result = directLines(text, wanted, note);
      let asked = false;
      const first = result.lines.find((entry) => !entry.skipped);
      if (!result.understood && args.useProvider === true && first) {
        const selection = getResolvedPipelineTextSelection().selection;
        if (!directionAsker) {
          const availability = getPipelineTextAvailability(selection);
          if (!availability.available) throw new Error(availability.reason || 'No text provider is ready. Choose one in Settings.');
        }
        if (isPaidTextSelection(selection)) await confirmSpending('voice_direct_line', args, 'Asking an online text model what a direction means');
        const ask = directionAsker || (async (prompt: string) => (await import('../../services/geminiService')).askVoiceTranslation(prompt, 'line'));
        const answer = parseDirectionAnswer(await ask(directionPrompt(note, first.before)));
        if (answer === null) throw new Error('The text provider\'s answer could not be read as a mood and a speed. Try other words.');
        result = directLines(text, wanted, note, answer ?? {});
        asked = true;
      }
      return {
        text: result.text, changed: result.changed, understood: result.understood, unknown: result.unknown, askedProvider: asked,
        lines: result.lines.map((entry) => ({
          line: entry.number, changed: entry.changed,
          ...(entry.skipped ? { skipped: entry.skipped } : { before: describeDeliveryOf(entry.before), after: describeDeliveryOf(entry.after), text: entry.line }),
        })),
      };
    },
  },
  {
    name: 'voice_clean',
    description: 'Cleans a voice clip from the Media Bin and adds the result as a new clip (free, local, nothing is sent anywhere, the original is left as it is): rumble below 80 Hz is taken out with a high-pass; mains hum (50 or 60 Hz and its harmonics up to 400 Hz) is looked for only in the quiet pauses, where a voice cannot be mistaken for it, and notched out; the level is brought to a loudness (-16 LUFS by default, ITU-R BS.1770 integrated, never raised more than 12 dB or past a -1 dBFS peak). It does not remove noise, gate, compress or de-click. Use it on a recording of a person (before voice_convert, transcription or a clone sample), not on a voice an engine made. Returns the new clip and a report: the hum lines found with how far they stood out, the share of the sound that was rumble, the loudness and peak before and after, the gain, and notes (for example that no pause was long enough to tell hum from the voice). Say honestly that it was measured, not listened to.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        mediaId: { type: 'string', description: 'Media Bin id of the audio clip' },
        highPassHz: { type: 'number', minimum: 0, maximum: 300, description: 'High-pass corner in Hz (default 80; 0 turns it off)' },
        hum: { type: 'boolean', description: 'Look for mains hum (default true)' },
        targetLufs: { type: 'number', minimum: -40, maximum: -6, description: 'Loudness to bring the clip to (default -16)' },
        level: { type: 'boolean', description: 'false leaves the level alone (default true)' },
      },
      required: ['mediaId'],
    },
    handler: async (args, ctx) => {
      const mediaId = str(args, 'mediaId');
      const item = ctx.getState().mediaItems.find((entry) => entry.id === mediaId);
      if (!item) throw new Error(`No media item "${mediaId}" in the Media Bin.`);
      if (item.type !== 'audio') throw new Error(`"${item.name}" is not an audio clip.`);
      const options = {
        ...(typeof args.highPassHz === 'number' && Number.isFinite(args.highPassHz) ? { highPassHz: Math.min(300, Math.max(0, args.highPassHz)) } : {}),
        ...(args.hum === false ? { hum: false } : {}),
        targetLufs: args.level === false ? null : (typeof args.targetLufs === 'number' && Number.isFinite(args.targetLufs) ? Math.min(-6, Math.max(-40, args.targetLufs)) : -16),
      };
      const cleaner = voiceCleaner || (await import('../../services/voiceCleanClip')).cleanMediaItem;
      const { item: cleaned, report, summary } = await cleaner(item, options);
      ctx.actions.addMediaItem(cleaned as never);
      return { mediaId: cleaned.id, name: cleaned.name, duration: cleaned.duration, summary, report, original: item.id };
    },
  },
  {
    name: 'voice_convert',
    description: 'Changes the voice of an audio clip from the Media Bin into another ElevenLabs voice with the ElevenLabs voice changer: the words, timing and delivery of the clip stay and the voice becomes the one given. Use it to give one character one voice in any language the original voice speaks (speak the line with a free voice first, then change it), or to re-voice a recording. The clip is sent to ElevenLabs once and uses credits, so it needs confirm: true. Returns a new Media Bin item and leaves the original. Pass the ElevenLabs voice id of a voice the user may use (their own, a library voice, or a clone they made with consent). A language the voice changer model does not list may come out wrong: the result carries a warning, tell the user and let them listen.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        mediaId: { type: 'string', description: 'Media Bin id of the audio clip to change' },
        voiceId: { type: 'string', description: 'ElevenLabs voice id to change it into' },
        voiceName: { type: 'string', description: 'A name for the voice, used in the new clip\'s name (for example the character)' },
        language: { type: 'string', description: 'The language of the clip ("hi", "gu", "en"), when known: it decides the model and the warning' },
        removeBackgroundNoise: { type: 'boolean', description: 'Let ElevenLabs remove background noise from the clip first (default false)' },
        ...CONFIRM_PROP,
      },
      required: ['mediaId', 'voiceId'],
    },
    handler: async (args, ctx) => {
      const mediaId = str(args, 'mediaId');
      const voiceId = str(args, 'voiceId').trim();
      const item = ctx.getState().mediaItems.find((entry) => entry.id === mediaId);
      if (!item) throw new Error(`No media item "${mediaId}" in the Media Bin.`);
      if (item.type !== 'audio') throw new Error(`"${item.name}" is not an audio clip.`);
      if (!voiceId) throw new Error('Pass the ElevenLabs voice id to change the clip into.');
      await confirmSpending('voice_convert', args, `Changing the voice of "${item.name}" with ElevenLabs`);
      const label = typeof args.voiceName === 'string' && args.voiceName.trim() ? args.voiceName.trim() : 'voice';
      const convert = voiceConverter || (await import('../../services/voiceConvertClip')).convertClipVoice;
      const result = await convert(item, { voiceId, label }, {
        removeBackgroundNoise: args.removeBackgroundNoise === true,
        language: typeof args.language === 'string' ? args.language : undefined,
      });
      ctx.actions.addMediaItem(result.item as never);
      return {
        mediaId: result.item.id, name: result.item.name, duration: result.item.duration, from: mediaId, voiceId,
        model: result.model.id, wordTimings: Array.isArray(result.item.wordTimings) ? result.item.wordTimings.length : 0,
        ...(result.warning ? { warning: result.warning } : {}),
      };
    },
  },
  {
    name: 'voice_check_speech',
    description: 'Hears a voice clip from the Media Bin once (transcribes it with the transcription provider chosen in Settings; spends credits, needs confirm: true) and compares what was heard with what the clip was meant to say, word by word in order, ignoring case and punctuation and forgiving small spelling differences. Returns the share of the words heard, a verdict (ok at 90% or more, check at 75% or more, otherwise bad), what was heard, and the words that were not heard or were extra. Use it after speaking a script with a paid or self-hosted voice, or a translation in Hindi, Gujarati or another language, to find lines the voice skipped or misread; then fix them with the pronunciation list or a new take. The text defaults to the text the clip was made from; if a line holds directives ([pause], [[shown|spoken]]) pass it as written and the spoken form is compared. A transcription can get a word wrong that the voice said right: say so to the user and let them listen. If the user turned on key terms (Voice page, Pronunciation), the written words of the pronunciation list go with the request (the Voice page also adds the names of the project characters; this tool does not), and ElevenLabs Scribe charges 20% more for a request with key terms.',
    parameters: {
      type: 'object',
      properties: {
        mediaId: { type: 'string', description: 'Media Bin id of the voice clip (returned by voice_speak)' },
        text: { type: 'string', description: 'What the clip was meant to say, when it has no saved text or the text differs' },
        applyPronunciations: { type: 'boolean', description: 'Compare against the text with the Voice page pronunciation list applied (default true, as it was spoken)' },
        voice: { type: 'string', description: 'The id of the voice the clip was spoken with, so pronunciation entries for that voice are applied as they were when it spoke (entries for a language use the language of the voice or of the text)' },
        ...CONFIRM_PROP,
      },
      required: ['mediaId'],
    },
    handler: async (args, ctx) => {
      const mediaId = str(args, 'mediaId');
      const item = ctx.getState().mediaItems.find((entry) => entry.id === mediaId);
      if (!item) throw new Error(`No media item "${mediaId}" in the Media Bin.`);
      if (item.type !== 'audio') throw new Error(`"${item.name}" is not an audio clip.`);
      const meant = typeof args.text === 'string' && args.text.trim() ? args.text : String(item.prompt || '');
      if (!meant.trim()) throw new Error('This clip has no saved text. Pass what it was meant to say in "text".');
      if (!(await transcriptionFree())) await confirmSpending('voice_check_speech', args, `Checking "${item.name}" with a transcription`);
      const transcribe = dubTranscriber || (await import('../../services/voiceCaptions')).transcribeForDubbing;
      const result = await transcribe(item);
      const spoken = parseDirectives(meant).spoken || meant;
      const intended = voiceSpeakText(spoken, args.applyPronunciations !== false, typeof args.voice === 'string' ? args.voice.trim() : undefined);
      const check = compareSpoken(intended, result.words.map((word) => word.text).join(' '));
      return {
        mediaId, provider: result.provider, score: check.score, verdict: check.verdict, summary: checkLabel(check),
        words: check.total, heardWords: check.heardCount, heard: check.heard, missing: check.missing, extra: check.extra,
      };
    },
  },
  {
    name: 'voice_script_check',
    description: 'Checks a script for the Voice page directives without speaking anything (read-only and free): [mood: worried], [emotion: sad, tired], a bare [whispering] and [speed: 1.2] set how the whole line is said (speed, pitch and volume of Edge, Azure and Windows voices, speed, stability and style of ElevenLabs voices, and for Gemini voices a short instruction in front of the line such as "Say sadly:", which Gemini follows as it sees fit; the result lists them per line, with the Gemini instruction as geminiStyle, and for Eleven v3 voices, which take no stability or style, the audio tags it would be sent as elevenV3Tags), and [pause 1s], [pause 500ms], [pause 2], [pause] (0.6 s), [short pause], [beat], [long pause] (silence, at most 10 s; a bare number is seconds, over 10 it is milliseconds), [[shown|spoken]] (captions show the first, the voice says the second; [[(laughs)|]] is shown but not spoken), [interrupt] (the line starts before the one it cuts into ends, when placed with voice_dialogue_place), and unknown [tags] (never spoken), except that a sound cue (a word or two in brackets without a colon: [laughs], [sighs], [clears throat]) is sent where it stands to Eleven v3 and later ElevenLabs models, which act on it as they see fit (pass model, for example eleven_v3, to check for such a model; the result lists soundCues and whether they are sent; for every other voice a cue is skipped and flagged). A line that starts with // is a comment for the writer: it is not spoken, not shown in captions, not a clip and not translated, and the result counts them in comments. Returns the text as captions will show it, the total pause time, warnings with line numbers, and per line how many pieces it is spoken in. Pass maxChars to see how a line would be cut at sentence ends for an engine with a text limit.',
    parameters: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'The script, one clip per line' },
        maxChars: { type: 'number', minimum: 0, maximum: 100000, description: 'Longest text one engine call takes; longer lines are cut at sentence ends (including the Hindi danda). 0 or empty: not cut.' },
        model: { type: 'string', description: 'The ElevenLabs model id to check for (for example eleven_v3). With a model that takes audio tags, sound cues like [laughs] are kept and reported as sent; without one they are skipped.' },
      },
      required: ['text'],
    },
    handler: async (args) => {
      const text = str(args, 'text');
      const maxChars = typeof args.maxChars === 'number' ? Math.max(0, Math.round(args.maxChars)) : 0;
      const soundCues = typeof args.model === 'string' && acceptsCues({ engine: 'elevenlabs', model: args.model });
      const script = parseScriptText(text, { soundCues });
      const plans = text.split(/\r\n?|\n/).map((raw, index) => ({ line: index + 1, plan: planScript(raw, { maxChars, line: index + 1, soundCues }) })).filter((entry) => entry.plan.parts.length > 0);
      return {
        usesDirectives: script.used,
        summary: describeScriptTools(script) || 'no directives',
        ...(script.cues ? { soundCues: script.cues, soundCuesSent: script.cuesSent } : {}),
        shownText: script.shown,
        pauses: script.pauses,
        pauseSeconds: script.pauseSeconds,
        interruptions: script.interrupts,
        linesWithMoodOrSpeed: script.deliveries,
        shownSpokenPairs: script.substitutions,
        ...(script.comments ? { comments: script.comments } : {}),
        warnings: script.notes.filter((note) => note.level === 'warn').map((note) => ({ line: note.line, message: note.message })),
        notes: script.notes.filter((note) => note.level === 'info').map((note) => ({ line: note.line, message: note.message })),
        lines: plans.slice(0, 200).map(({ line, plan }) => ({
          line,
          pieces: plan.speechParts,
          silentSeconds: Math.round(plan.parts.reduce((sum, part) => sum + (part.kind === 'pause' ? part.seconds : 0), 0) * 1000) / 1000,
          ...(plan.chunked ? { cutAtSentenceEnds: true } : {}),
          ...(plan.interrupts ? { interrupts: true } : {}),
          ...(plan.delivery ? { delivery: plan.delivery } : {}),
          ...(deliveryStyle(plan.delivery) ? { geminiStyle: deliveryStyle(plan.delivery) } : {}),
          ...(deliveryTags(plan.delivery) ? { elevenV3Tags: deliveryTags(plan.delivery) } : {}),
          ...(plan.spoken !== plan.shown ? { spoken: plan.spoken } : {}),
          ...(plan.cues?.length ? { soundCues: plan.cues } : {}),
        })),
      };
    },
  },
  {
    name: 'voice_captions',
    description: 'Returns captions for a voice clip in the Media Bin as SRT, WebVTT, ASS karaoke subtitles, @remotion/captions JSON or word timings (JSON). Edge voice clips carry the time of every word from the voice itself (source "edge"); a clip made by voice_speak or the Voice page with another engine carries where its speech is in its sound, and its words are placed on that speech (source "sound": better than a plain estimate, still not timed by the voice, say so to the user); any other clip is estimated from the text and the clip length (source "estimated", say so to the user) unless transcribe is true: that transcribes the clip once with the Settings transcription provider (Gemini or ElevenLabs Scribe, spends credits, needs confirm: true) and uses its word times for this reply only. The written text, with its punctuation, is what the captions show; it defaults to the text the clip was made from. If the user turned on key terms (Voice page, Pronunciation), the written words of the pronunciation list go with the request (the Voice page also adds the names of the project characters; this tool does not), and ElevenLabs Scribe charges 20% more for a request with key terms.',
    parameters: {
      type: 'object',
      properties: {
        mediaId: { type: 'string', description: 'Media Bin id of the voice clip (returned by voice_speak)' },
        format: { type: 'string', enum: CAPTION_FORMATS.map((entry) => entry.id), description: CAPTION_FORMAT_HELP },
        ...ASS_PROPS,
        text: { type: 'string', description: 'The written text of the clip, when the clip has no saved text' },
        speaker: { type: 'string', description: 'Speaker name to put in the captions' },
        transcribe: { type: 'boolean', description: 'Get real word times by transcribing the clip (needs confirm: true). Default false.' },
        ...CONFIRM_PROP,
      },
      required: ['mediaId'],
    },
    handler: async (args, ctx) => {
      const mediaId = str(args, 'mediaId');
      const item = ctx.getState().mediaItems.find((entry) => entry.id === mediaId);
      if (!item) throw new Error(`No media item "${mediaId}" in the Media Bin.`);
      if (item.type !== 'audio') throw new Error(`"${item.name}" is not an audio clip.`);
      const text = typeof args.text === 'string' && args.text.trim() ? args.text : String(item.prompt || '');
      if (!text.trim()) throw new Error('This clip has no saved text. Pass the written text in "text".');
      const format = (CAPTION_FORMATS.some((entry) => entry.id === args.format) ? args.format : 'srt') as CaptionFormat;
      let clip = item;
      if (args.transcribe === true) {
        if (!(await transcriptionFree())) await confirmSpending('voice_captions', args, 'Transcribing this clip');
        const { provider: _provider, ...timed } = await (await import('../../services/voiceCaptions')).transcribeClipWordTimings(item);
        clip = { ...item, ...timed };
      }
      const file = captionsForClip({ text, item: clip, speaker: typeof args.speaker === 'string' ? args.speaker : null }, format, assLook(args));
      if (!file.words) throw new Error('Nothing to caption: the clip has no length, so its words cannot be placed.');
      return {
        mediaId, format, filename: file.filename, source: file.source, timing: describeTimingSource(file.source),
        words: file.words, matched: file.matched, total: file.total, content: file.content,
      };
    },
  },
  {
    name: 'voice_server_get',
    description: 'Shows the custom voice server set up on the Voice page: its address, where it is (this computer, your network, Tailscale or outside), whether it is ready to use or why not, and whether a key is stored (never the key itself). Read-only. The server can only be changed by the user on the Voice page, so ask them if it is missing or wrong (voice_endpoint_select only chooses among the voice endpoints they saved in Settings; endpoints_list shows them). Use voice_speak with engine "custom" to speak with it.',
    parameters: { type: 'object', properties: {} },
    handler: async () => {
      const voice = await import('../../services/voiceStudio');
      const server = voice.loadVoiceServer();
      const { parseServerUrl, HOST_KIND_LABELS, voiceServerIsMetered } = await import('../../services/voiceServer.ts');
      const parsed = parseServerUrl(server.baseUrl);
      return {
        configured: Boolean(server.baseUrl.trim()),
        address: parsed.ok ? parsed.href : server.baseUrl,
        where: parsed.ok ? HOST_KIND_LABELS[parsed.kind!] : null,
        outsideYourNetwork: voiceServerIsMetered(server),
        savedEndpointModel: voice.loadVoiceEndpoint() || null,
        problem: voice.customVoiceProblem(),
        mode: server.mode,
        model: server.model || null,
        language: server.language || null,
        audioFormat: server.responseFormat,
        hasKey: Boolean(voice.loadVoiceServerKey(server.baseUrl)),
        hasVoiceList: Boolean(server.voicesPath.trim()),
      };
    },
  },
  {
    name: 'voice_models_list',
    description: 'Lists voice models the editor will be able to use once models can be added (speech, cloning, voice from a description, voice conversion, speech to text, translation, speaker labels), with their licence and whether commercial use is allowed ("yes", "conditional" or "no" = personal use only), the languages among Hindi, Gujarati and German they handle, and the hardware the projects say they need. Read-only and nothing is installed: the list shows what exists, not what is available here. Licences are as the projects stated them on ' + VOICE_MODELS_CHECKED + '; tell the user to read the model page before client work.',
    parameters: {
      type: 'object',
      properties: {
        use: { type: 'string', enum: ['all', 'commercial', 'allowed'], description: 'commercial = commercial use allowed outright; allowed = also models with conditions. Default all.' },
        task: { type: 'string', enum: ['all', ...Object.keys(VOICE_MODEL_TASK_LABELS)], description: 'speak, clone, design, convert, transcribe, translate or speakers' },
        language: { type: 'string', enum: Object.keys(CORE_LANGUAGE_LABELS), description: 'hi, gu or de' },
        fitsGb: { type: 'number', minimum: 0, maximum: 80, description: 'Only models whose projects name at most this much video memory (their estimate, often from a bigger card)' },
        cpuOnly: { type: 'boolean', description: 'Only models the projects say can run on a processor (maybe slowly)' },
        query: { type: 'string', description: 'Search name, language, licence or note' },
      },
    },
    handler: async (args) => {
      const found = filterVoiceModels({
        use: args.use === 'commercial' || args.use === 'allowed' ? args.use : 'all',
        task: typeof args.task === 'string' && args.task in VOICE_MODEL_TASK_LABELS ? args.task as VoiceModelTask : 'all',
        language: typeof args.language === 'string' && args.language in CORE_LANGUAGE_LABELS ? args.language as CoreLanguage : undefined,
        fitsGb: typeof args.fitsGb === 'number' ? args.fitsGb : undefined,
        cpuOnly: args.cpuOnly === true,
        query: typeof args.query === 'string' ? args.query : undefined,
      });
      return {
        checked: VOICE_MODELS_CHECKED, total: VOICE_MODELS.length, matches: found.length, installed: 0,
        models: found.map((model) => ({
          id: model.id, name: model.name, tasks: model.tasks, languages: model.languages, covers: model.covers, licence: model.licence,
          commercialUse: model.commercial, commercialUseLabel: COMMERCIAL_LABELS[model.commercial], hardware: model.hardware, note: model.note, tried: model.verified,
        })),
      };
    },
  },
  {
    name: 'voice_pronunciations_get',
    description: 'Lists the Voice page pronunciation list: "write" is the word as written in a script, "say" what the voice reads instead, matchCase whether the letter case must match. Applied as whole words, longest first, to every engine just before speaking. An entry may carry "language" (a code such as "gu": only for voices that speak it) and/or "voice" (a voice id: only that voice); for the same word the narrowest entry wins (voice and language, voice, language, every voice).',
    parameters: { type: 'object', properties: {} },
    handler: async () => {
      const entries = loadPronunciations();
      return { count: entries.length, entries };
    },
  },
  {
    name: 'voice_pronunciations_set',
    description: 'Changes the Voice page pronunciation list. mode "add" (default) adds entries or updates the ones with the same word and scope; "replace" replaces the whole list. remove deletes a word in every scope. Example entries: { "write": "Ekadashi", "say": "Eka-dashi" } (every voice), { "write": "Meera", "say": "મીરા", "language": "gu" } (voices that speak Gujarati), { "write": "Meera", "say": "Mee-ra", "voice": "en-US-AriaNeural" } (one voice). An entry whose language cannot be read is left out, never made an entry for every voice.',
    writes: true,
    parameters: {
      type: 'object',
      properties: {
        entries: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              write: { type: 'string', description: 'Word or phrase as written' },
              say: { type: 'string', description: 'What the voice reads instead' },
              matchCase: { type: 'boolean', description: 'Only when the case matches exactly. Default false.' },
              language: { type: 'string', description: 'Only for voices that speak this language: a code such as "gu" or "hi", or its name. Edge and Azure voices carry their language in the name; for other voices it is read from the letters of the text.' },
              voice: { type: 'string', description: 'Only for this voice (its id, as voice_speak takes it)' },
            },
            required: ['write', 'say'],
          },
        },
        mode: { type: 'string', enum: ['add', 'replace'], description: 'Default add' },
        remove: { type: 'array', items: { type: 'string' }, description: 'Words to delete (any case)' },
      },
    },
    handler: async (args) => {
      const incoming = sanitizePronunciations(Array.isArray(args.entries) ? args.entries : []);
      const remove = new Set((Array.isArray(args.remove) ? args.remove : []).filter((word): word is string => typeof word === 'string').map((word) => word.trim().normalize('NFC').toLowerCase()));
      const mode = args.mode === 'replace' ? 'replace' : 'add';
      const next = mergePronunciations(loadPronunciations(), incoming, mode).filter((entry) => !remove.has(entry.write.toLowerCase()));
      savePronunciations(next, { announce: true });
      return { count: next.length, entries: next };
    },
  },
];

export const VOICE_SCRIPTFLOW_TOOLS = tools;

registerStudioToolModule({ id: 'voice-scriptflow', label: 'ScriptFlow and Voice', tools });
