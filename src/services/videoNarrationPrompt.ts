// A shot keeps its spoken line in `voiceoverText`, apart from the motion prompt. Video models
// that make their own sound only speak what the prompt tells them to, so a prompt without the
// line came back with ambience and music and no voice. This adds the line to the prompt that
// is sent; the shot's saved motion prompt is left alone.

import { getVideoModelFact } from '../data/videoModelFacts.ts';
import { MACHGEN_VIDEO_MODELS } from './machgenModels.ts';

export type NarrationSpeaker = {
  /** 'narrator' is an unseen voice; 'character' is someone in the shot. */
  type?: 'narrator' | 'character';
  name?: string;
  /** How the voice sounds, e.g. "Warm mid-range adult English voice, unhurried". */
  voiceNotes?: string;
  /** True for a reference that is never drawn (a narrator). */
  voiceOnly?: boolean;
  /** Who is speaking. When unset it is read from the voice notes and the description, if they say. */
  voiceType?: VoiceType;
  /** Other text about the speaker (the description), read for the voice type when it is not chosen. */
  about?: string;
};

/** Who a voice belongs to. Naming it fixes both the gender and the rough age. */
export type VoiceType = 'man' | 'woman' | 'boy' | 'girl';
export const VOICE_TYPES: VoiceType[] = ['man', 'woman', 'boy', 'girl'];
export const VOICE_TYPE_LABELS: Record<VoiceType, string> = { man: 'Man', woman: 'Woman', boy: 'Boy', girl: 'Girl' };
const VOICE_PEOPLE: Record<VoiceType, { person: string; article: string }> = {
  man: { person: 'adult man', article: 'an' },
  woman: { person: 'adult woman', article: 'an' },
  boy: { person: 'young boy', article: 'a' },
  girl: { person: 'young girl', article: 'a' },
};
/**
 * The same words in every clip, so the model is given one fixed target for the voice instead of
 * choosing again each time. Words cannot make separate clips share one voice exactly, but they
 * narrow what the model may pick: register, timbre, accent, pace, loudness and delivery.
 */
const VOICE_PROFILE: Record<VoiceType, string> = {
  man: 'a middle-aged man, mid-register baritone, warm even timbre, neutral accent, unhurried documentary pace, steady medium volume, plain delivery with no acting and no change of mood between clips',
  woman: 'a middle-aged woman, mid-register alto, warm even timbre, neutral accent, unhurried documentary pace, steady medium volume, plain delivery with no acting and no change of mood between clips',
  boy: 'a young boy, light clear voice, neutral accent, natural pace, steady medium volume, plain delivery',
  girl: 'a young girl, light clear voice, neutral accent, natural pace, steady medium volume, plain delivery',
};
/** Notes that already name an accent ("indian accent", "English as spoken in India"). */
const NAMES_ACCENT = /\baccent\b|\bas spoken in\b/i;

/**
 * The fixed profile for one clip. It must not argue with what was already said about the voice: where the notes name an accent it does
 * not ask for a neutral one, and a character who is seen is not given an age the picture may not have (an unseen narrator keeps it, so
 * a film's narration sounds as it did).
 */
const voiceProfile = (type: VoiceType, notes: string | undefined, onScreen: boolean): string => {
  let text = VOICE_PROFILE[type];
  if (NAMES_ACCENT.test(notes || '')) text = text.replace('neutral accent, ', '');
  if (onScreen) text = text.replace('a middle-aged ', 'an adult ');
  return text;
};

export const isVoiceType = (value: unknown): value is VoiceType => VOICE_TYPES.includes(value as VoiceType);

const VOICE_WORDS: Record<VoiceType, RegExp> = {
  man: /\b(man|man's|male|gentleman|masculine|baritone|tenor|grandfather|father|uncle)\b/,
  woman: /\b(woman|woman's|female|lady|feminine|soprano|alto|contralto|mezzo|grandmother|mother|aunt)\b/,
  boy: /\b(boy|boy's|schoolboy)\b/,
  girl: /\b(girl|girl's|schoolgirl)\b/,
};

/**
 * Reads "man", "woman", "boy" or "girl" (and words like "male" or "baritone") from what is
 * written about a speaker. Returns null when the text does not say, or names more than one.
 */
export const inferVoiceType = (text: string | null | undefined): VoiceType | null => {
  const value = String(text || '').toLowerCase();
  const found = VOICE_TYPES.filter((type) => VOICE_WORDS[type].test(value));
  return found.length === 1 ? found[0] : null;
};

/** The voice a model is asked for: the one chosen, else what the notes say, else what the description says. */
export const resolveVoiceType = (speaker: Pick<NarrationSpeaker, 'voiceType' | 'voiceNotes' | 'about'>): VoiceType | null => {
  if (isVoiceType(speaker.voiceType)) return speaker.voiceType;
  return inferVoiceType(speaker.voiceNotes) || inferVoiceType(speaker.about);
};

export type SpeakingModelOptions = {
  /** Protocol of the self-hosted adapter, for 'custom-video'. */
  customProtocol?: string | null;
  /** The Kling "generate audio" switch on the Filming page. */
  klingAudio?: boolean;
  /** The LTX "generate audio" switch on the Filming page. */
  ltxAudio?: boolean;
  /** True when the model comes from the catalogue and its entry has an audio switch. */
  catalogAudio?: boolean;
};

// What makes sound is read from the model tables (audit F-0434), so a new model there is not silent here by omission.
/** Models with their own sound that no table covers: the fal and xAI routes, which send sound on unless told otherwise. */
const ALWAYS_SPEAKING = new Set([
  'gemini-omni',
  'seedance-2-fal', 'seedance-25-i2v-fal', 'seedance-25-t2v-fal',
  'grok-video', 'grok-imagine-i2v-fal',
  'flux-3-t2v-fal', 'flux-3-i2v-fal', 'happy-horse-t2v-fal', 'happy-horse-i2v-fal', 'minimax-h3-reference-fal',
]);
/** MachGen models as the Project pages name them ("LTX-2.3-Pro" is "machgen-ltx-23-pro"). */
const MACHGEN_SPEAKING = new Set(Object.entries(MACHGEN_VIDEO_MODELS)
  .filter(([, spec]) => spec.audio)
  .map(([model]) => `machgen-${model.toLowerCase().replace(/\./g, '')}`));
const KLING_WITH_AUDIO = new Set(['kling-v3-pro-t2v-fal', 'kling-v3-pro-i2v-fal', 'kling-o3-pro-fal']);

/**
 * Models that write their own soundtrack, speech included, from the prompt alone. Models that
 * take a recorded voiceover as input (LTX audio-to-video, Seedance Omni, Wan) are not in this
 * list: they speak the recording, not the prompt.
 */
export const modelSpeaksFromPrompt = (modelId: string | null | undefined, options: SpeakingModelOptions | string | null = {}): boolean => {
  const settings: SpeakingModelOptions = typeof options === 'string' ? { customProtocol: options } : (options || {});
  const id = String(modelId || '').toLowerCase();
  if (id === 'custom-video') return settings.customProtocol === 'veo-studio';
  if (id.startsWith('veo')) return true;
  if (ALWAYS_SPEAKING.has(id)) return true;
  if (KLING_WITH_AUDIO.has(id)) return Boolean(settings.klingAudio);
  if (id === 'ltx-23-pro') return Boolean(settings.ltxAudio);
  if (MACHGEN_SPEAKING.has(id) || getVideoModelFact(id)?.audio) return true;
  return Boolean(settings.catalogAudio);
};

// ---------------------------------------------------------------------------
// Voice source: who speaks a shot's line.

/**
 * 'auto'     a recorded voiceover wins; without one, a speaking model says the line.
 * 'model'    the video model says the line, even when a recording exists.
 * 'provider' the recorded voiceover is the voice; the clip is filmed without speech.
 * 'none'     no voice at all; ambience and music only.
 */
export type VoiceSource = 'auto' | 'model' | 'provider' | 'none';
export const VOICE_SOURCES: VoiceSource[] = ['auto', 'model', 'provider', 'none'];
export const VOICE_SOURCE_LABELS: Record<VoiceSource, string> = {
  auto: 'Automatic',
  model: 'Video model speaks',
  provider: 'Recorded voiceover',
  none: 'No voice',
};
export const VOICE_SOURCE_HINTS: Record<VoiceSource, string> = {
  auto: 'A shot with a recorded voiceover uses the recording (a character on screen moves their mouth to it on a model that takes a recording); any other shot has its line spoken by the video model.',
  model: 'The video model speaks each shot\'s line. The voice is described in words and can differ from clip to clip.',
  provider: 'The voice is the recorded voiceover, the same in every shot. Clips are filmed without speech, except that a character on screen moves their mouth to the recording on a model that takes one.',
  none: 'Clips are filmed with ambience and music only.',
};
export const isVoiceSource = (value: unknown): value is VoiceSource => VOICE_SOURCES.includes(value as VoiceSource);

/** The shot's own choice, else the project's, else automatic. */
export const resolveVoiceSource = (shotSource: unknown, projectSource: unknown): VoiceSource =>
  (isVoiceSource(shotSource) ? shotSource : isVoiceSource(projectSource) ? projectSource : 'auto');

export const NO_SPEECH_SENTENCE = 'Audio: ambience and music only. No voice-over, no dialogue, nobody speaks or moves their lips. No subtitles, no on-screen text.';
/** The same, for a film whose Sound policy asks for no music: it must not say "and music" next to "no music". */
export const NO_SPEECH_NO_MUSIC_SENTENCE = 'Audio: ambience and sound effects only. No voice-over, no dialogue, no music, nobody speaks or moves their lips. No subtitles, no on-screen text.';

export type VoicePlan = {
  /** 'line': the model says the line. 'silent': the model is told not to speak. 'unchanged': the prompt is sent as it is. */
  mode: 'line' | 'silent' | 'unchanged';
  /** Something the user should know about this shot, when the choice cannot be met. */
  note?: string;
};

export const planVoice = (input: { source: VoiceSource; modelSpeaks: boolean; hasLine: boolean; hasRecording: boolean }): VoicePlan => {
  const { source, modelSpeaks, hasLine, hasRecording } = input;
  if (source === 'none') return { mode: modelSpeaks ? 'silent' : 'unchanged' };
  if (source === 'provider') {
    return { mode: modelSpeaks ? 'silent' : 'unchanged', note: hasLine && !hasRecording ? 'No recorded voiceover yet, so this clip has no voice.' : undefined };
  }
  if (source === 'model') {
    if (!hasLine) return { mode: 'unchanged' };
    return modelSpeaks ? { mode: 'line' } : { mode: 'unchanged', note: 'This video model does not speak, so the clip has no voice.' };
  }
  // Automatic: what the editor did before there was a choice.
  if (hasRecording) return { mode: 'unchanged' };
  return modelSpeaks && hasLine ? { mode: 'line' } : { mode: 'unchanged' };
};

const squash = (value: string) => value.replace(/\s+/g, ' ').trim();
const comparable = (value: string) => squash(value).toLowerCase().replace(/[“”"'‘’]/g, '');

/** Quotes inside the line would end the quoted speech early. */
const quoteLine = (line: string) => `"${squash(line).replace(/["“”]/g, "'")}"`;

const voiceClause = (notes?: string) => {
  const text = squash(notes || '').replace(/[.;,\s]+$/, '');
  return text ? ` Voice: ${text.length > 160 ? `${text.slice(0, 160).replace(/\s+\S*$/, '')}` : text}.` : '';
};

export const buildNarrationSentence = (line: string, speaker: NarrationSpeaker = {}): string => {
  const spoken = squash(line);
  if (!spoken) return '';
  const name = squash(speaker.name || '');
  const unseen = speaker.type !== 'character' || speaker.voiceOnly === true;
  // Every clip is generated on its own, so the voice is pinned down as far as words can: who
  // speaks is named in the same words each time, and the model is told it is one fixed speaker.
  const voice = resolveVoiceType(speaker);
  const who = voice ? VOICE_PEOPLE[voice] : null;
  const fixed = who
    ? ` The voice is one ${who.person}, the same ${who.person} in every clip of this film: do not change the voice's gender, age, pitch or accent. Voice profile, identical in every clip: ${voiceProfile(voice!, speaker.voiceNotes, !unseen)}.`
    : ' The voice is one speaker, the same in every clip of this film: do not change its age, pitch or accent.';
  if (unseen) {
    return `Audio: an off-screen narrator${who ? `, ${who.article} ${who.person},` : ''} says in voice-over: ${quoteLine(spoken)}${voiceClause(speaker.voiceNotes)}${fixed} `
      + 'The narrator is never seen and nobody on screen speaks or moves their lips. Keep music and ambience quiet under the voice. No subtitles, no on-screen text.';
  }
  return `Audio: ${name || 'The character'} says: ${quoteLine(spoken)}${voiceClause(speaker.voiceNotes)}${fixed} No subtitles, no on-screen text.`;
};

/** Tells a model that makes its own sound not to add speech. Returns the prompt unchanged when it already says so. */
export const withoutSpeech = (prompt: string, options: { music?: boolean } = {}): string => {
  const body = String(prompt || '').trim();
  const sentence = options.music === false ? NO_SPEECH_NO_MUSIC_SENTENCE : NO_SPEECH_SENTENCE;
  if (!body || body.includes(NO_SPEECH_SENTENCE) || body.includes(NO_SPEECH_NO_MUSIC_SENTENCE)) return body;
  return `${body}${/[.!?"”]$/.test(body) ? '' : '.'} ${sentence}`;
};

/** The prompt to send for a shot, following its voice plan. */
export const applyVoicePlan = (prompt: string, plan: VoicePlan, line: string | null | undefined, speaker: NarrationSpeaker = {}, options: { music?: boolean } = {}): string => (
  plan.mode === 'line' ? withNarration(prompt, line, speaker) : plan.mode === 'silent' ? withoutSpeech(prompt, options) : String(prompt || '').trim()
);

/**
 * The prompt to send for a shot with a spoken line. Returns the prompt unchanged when there is
 * no line or the prompt already carries it (a hand-written prompt, or a second pass).
 */
export const withNarration = (prompt: string, line: string | null | undefined, speaker: NarrationSpeaker = {}): string => {
  const body = String(prompt || '').trim();
  const spoken = squash(String(line || ''));
  if (!body || !spoken) return body;
  if (comparable(body).includes(comparable(spoken))) return body;
  const sentence = buildNarrationSentence(spoken, speaker);
  return `${body.replace(/\s+$/, '')}${/[.!?"”]$/.test(body) ? '' : '.'} ${sentence}`;
};

/**
 * Whether the first filming batch should ask who speaks the narration: only when the project asked to be asked
 * and no voice was chosen since (a choice on the Filming page, such as "No voice", answers the question).
 */
export const shouldAskWhoSpeaks = (bible: { voiceChoicePending?: boolean; voiceSource?: unknown } | null | undefined, hasNarration: boolean): boolean =>
  Boolean(bible?.voiceChoicePending) && !isVoiceSource(bible?.voiceSource) && hasNarration;
