import type { SubtitleWordTiming } from '../types.ts';
import { recordUsage, usageFields, type UsageTag } from '../utils/usageTracker.ts';
import { assertProviderOutputReady } from './providerOutputPreflight.ts';
import { startTask } from './taskCenter.ts';
import { limitKeyTerms } from './voiceKeyTerms.ts';
import { isWhisperLanguage, isWhisperModelKey, type WhisperModelKey } from './whisperChunks.ts';

/** local-whisper: Whisper base on this computer (desktop app, installed on the Voice page): free, offline, no key; the word times are placed on the speech. */
export type TranscriptionProvider = 'gemini' | 'elevenlabs-scribe-v3' | 'deepgram' | 'local-whisper';
/** `keyTerms`: names and words to spell as given (Scribe's keyterms, costing 20% more; for Gemini a sentence in the instruction). */
export type TranscriptionAudioInput = { base64: string; mimeType: string; durationSeconds?: number; keyTerms?: string[]; usage?: UsageTag };
export type TimedTranscript = { transcript: string; words: SubtitleWordTiming[]; languageCode?: string; provider: string; modelId: string };
export const TRANSCRIPTION_PROVIDER_KEY = 'transcription_provider_v1';
export const ELEVENLABS_SCRIBE_MODEL_ID = 'scribe_v3';

export const DEEPGRAM_MODEL_ID = 'nova-3';
export const DEEPGRAM_KEY_STORAGE = 'deepgram_api_key';

const KNOWN_PROVIDERS: readonly TranscriptionProvider[] = ['gemini', 'elevenlabs-scribe-v3', 'deepgram', 'local-whisper'];

export const getTranscriptionProvider = (): TranscriptionProvider => {
  if (typeof window === 'undefined') return 'gemini';
  const saved = window.localStorage.getItem(TRANSCRIPTION_PROVIDER_KEY);
  return KNOWN_PROVIDERS.includes(saved as TranscriptionProvider) ? saved as TranscriptionProvider : 'gemini';
};

export const setTranscriptionProvider = (provider: TranscriptionProvider): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TRANSCRIPTION_PROVIDER_KEY, KNOWN_PROVIDERS.includes(provider) ? provider : 'gemini');
};

/** True when the provider chosen now costs nothing and sends nothing out (the offline one): callers then skip the "this can use credits" question. */
export const transcriptionIsFree = (): boolean => getTranscriptionProvider() === 'local-whisper';

/** The offline transcription's model size (base, small or turbo) and language ("" = detect), kept with the other settings of this page. */
export const LOCAL_WHISPER_MODEL_KEY = 'local_whisper_model_v1';
export const LOCAL_WHISPER_LANGUAGE_KEY = 'local_whisper_language_v1';
export const getLocalWhisperModel = (): WhisperModelKey => {
  if (typeof window === 'undefined') return 'base';
  const saved = window.localStorage.getItem(LOCAL_WHISPER_MODEL_KEY);
  return isWhisperModelKey(saved) ? saved : 'base';
};
export const setLocalWhisperModel = (model: WhisperModelKey): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOCAL_WHISPER_MODEL_KEY, isWhisperModelKey(model) ? model : 'base');
};
export const getLocalWhisperLanguage = (): string => {
  if (typeof window === 'undefined') return '';
  const saved = window.localStorage.getItem(LOCAL_WHISPER_LANGUAGE_KEY);
  return isWhisperLanguage(saved) ? saved : '';
};
export const setLocalWhisperLanguage = (language: string): void => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LOCAL_WHISPER_LANGUAGE_KEY, isWhisperLanguage(language) ? language : '');
};

// What the page last learned about the offline model (see localWhisper.ts); unknown counts as possible, and a transcription says what to do when it is missing.
let whisperInstalled: boolean | undefined;
export const rememberLocalWhisperInstalled = (installed: boolean): void => { whisperInstalled = installed; };
export const knownLocalWhisperInstalled = (): boolean | undefined => whisperInstalled;

export const isTranscriptionProviderConfigured = (geminiReady = false): boolean => {
  const provider = getTranscriptionProvider();
  if (provider === 'gemini') return geminiReady;
  if (provider === 'local-whisper') return typeof window !== 'undefined' && Boolean((window as { electron?: { localWhisper?: unknown } }).electron?.localWhisper) && whisperInstalled !== false;
  if (provider === 'deepgram') return typeof window !== 'undefined' && Boolean(window.localStorage.getItem(DEEPGRAM_KEY_STORAGE)?.trim());
  return typeof window !== 'undefined' && Boolean(window.localStorage.getItem('elevenlabs_api_key')?.trim());
};

type ScribeWord = { text?: string; start?: number | null; end?: number | null; type?: string; speaker_id?: string | null };
type ScribeResponse = { text?: string; words?: ScribeWord[]; language_code?: string };
const MAX_SCRIBE_BYTES = 3 * 1024 * 1024 * 1024;
const SCRIBE_MIME_EXTENSIONS: Record<string, string> = {
  'audio/aac': 'aac', 'audio/x-aac': 'aac', 'audio/x-aiff': 'aiff', 'audio/aiff': 'aiff',
  'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mpeg3': 'mp3',
  'audio/x-mpeg-3': 'mp3', 'audio/opus': 'opus', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
  'audio/webm': 'webm', 'audio/flac': 'flac', 'audio/x-flac': 'flac', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a',
  'video/mp4': 'mp4', 'video/x-msvideo': 'avi', 'video/x-matroska': 'mkv', 'video/quicktime': 'mov',
  'video/x-ms-wmv': 'wmv', 'video/x-flv': 'flv', 'video/webm': 'webm', 'video/mpeg': 'mpeg', 'video/3gpp': '3gp',
};

const describeScribeFailure = (status: number, body: string, statusText: string): string => {
  const detail = body.trim() || statusText || 'Unknown provider error';
  if (status === 401 || status === 403) return `ElevenLabs rejected the API key or access tier (${status}): ${detail}`;
  if (status === 402) return `ElevenLabs reports insufficient credits (${status}): ${detail}`;
  if (status === 413) return `The media exceeds ElevenLabs upload limits (${status}): ${detail}`;
  if (status === 429) return `ElevenLabs rate or concurrency limit reached (${status}): ${detail}`;
  if (status >= 500) return `ElevenLabs processing is temporarily unavailable (${status}): ${detail}`;
  return `ElevenLabs transcription failed (${status}): ${detail}`;
};

export const normalizeScribeTranscript = (payload: ScribeResponse): TimedTranscript => {
  const words = (Array.isArray(payload.words) ? payload.words : [])
    .filter((entry) => entry?.type === 'word' && typeof entry.start === 'number' && typeof entry.end === 'number')
    .map((entry) => ({ text: String(entry.text || '').trim(), start: Math.max(0, entry.start!), end: Math.max(0, entry.end!), ...(entry.speaker_id ? { speakerId: entry.speaker_id } : {}) }))
    .filter((entry) => entry.text && entry.end >= entry.start)
    .sort((left, right) => left.start - right.start);
  return { transcript: String(payload.text || words.map((word) => word.text).join(' ')).trim(), words, languageCode: payload.language_code, provider: 'elevenlabs', modelId: ELEVENLABS_SCRIBE_MODEL_ID };
};

export const transcribeWithScribe = async (audio: TranscriptionAudioInput, fetchImpl: typeof fetch = fetch, timeoutMs = 10 * 60_000): Promise<TimedTranscript> => {
  const key = typeof window !== 'undefined' ? window.localStorage.getItem('elevenlabs_api_key')?.trim() : '';
  assertProviderOutputReady('elevenlabs', Boolean(key), false);
  const normalizedMime = String(audio.mimeType || '').split(';')[0].trim().toLowerCase();
  const extension = SCRIBE_MIME_EXTENSIONS[normalizedMime];
  if (!extension) throw new Error(`ElevenLabs Scribe does not support ${audio.mimeType || 'this media type'}. Use WAV, MP3, M4A, FLAC, WebM, MP4, MOV, MKV, AVI, WMV, FLV, MPEG or 3GP.`);
  const estimatedBytes = Math.floor((audio.base64.length * 3) / 4) - (audio.base64.endsWith('==') ? 2 : audio.base64.endsWith('=') ? 1 : 0);
  if (estimatedBytes > MAX_SCRIBE_BYTES) throw new Error('ElevenLabs Scribe accepts files up to 3 GB in this Studio integration.');
  if (audio.durationSeconds && audio.durationSeconds > 10 * 60 * 60) throw new Error('ElevenLabs Scribe standard transcription supports media up to 10 hours.');
  const binary = atob(audio.base64); const bytes = new Uint8Array(binary.length); for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const form = new FormData(); form.append('file', new Blob([bytes], { type: normalizedMime }), `studio-transcript.${extension}`); form.append('model_id', ELEVENLABS_SCRIBE_MODEL_ID); form.append('timestamps_granularity', 'word'); form.append('diarize', 'true'); form.append('tag_audio_events', 'false');
  // Key terms are sent one field each, and only the ones ElevenLabs accepts (a refused term would fail the whole request).
  const keyTerms = limitKeyTerms(audio.keyTerms);
  for (const term of keyTerms) form.append('keyterms', term);
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, Math.max(1, timeoutMs));
  const task = startTask({ label: 'Scribe v3 transcription', kind: 'audio', provider: 'elevenlabs', modelId: ELEVENLABS_SCRIBE_MODEL_ID, message: 'Transcribing…', estimatedMs: 60_000, cancel: () => controller.abort(), cancelMessage: 'Transcription cancelled.' });
  try {
    const response = await fetchImpl('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': key! }, body: form, signal: controller.signal });
    if (!response.ok) { const body = await response.text().catch(() => ''); throw new Error(describeScribeFailure(response.status, body, response.statusText)); }
    const result = normalizeScribeTranscript(await response.json() as ScribeResponse); if (!result.transcript) throw new Error('ElevenLabs transcription returned no spoken words.');
    const duration = result.words.reduce((max, word) => Math.max(max, word.end), 0); recordUsage({ provider: 'elevenlabs', model: ELEVENLABS_SCRIBE_MODEL_ID, kind: 'audio', units: Math.max(0.01, duration / 60), unitLabel: 'minute', note: keyTerms.length ? `Scribe transcription with ${keyTerms.length} key terms (+20%)` : 'Scribe transcription', ...usageFields(audio.usage) }); task.complete('Transcript ready'); return result;
  } catch (error) {
    if (timedOut) { const timeoutError = new Error('ElevenLabs transcription timed out after 10 minutes. No provider fallback was attempted.'); task.fail(timeoutError); throw timeoutError; }
    if (controller.signal.aborted) task.cancel(); else task.fail(error);
    throw error;
  } finally { clearTimeout(timeout); }
};

type DeepgramWord = { word?: string; punctuated_word?: string; start?: number; end?: number; speaker?: number };
type DeepgramResponse = { results?: { channels?: Array<{ detected_language?: string; alternatives?: Array<{ transcript?: string; words?: DeepgramWord[] }> }> } };

/** Turns a Deepgram pre-recorded answer into the Studio's timed transcript. Words keep their punctuation, as the other providers do. */
export const normalizeDeepgramTranscript = (payload: DeepgramResponse): TimedTranscript => {
  const channel = payload.results?.channels?.[0];
  const alternative = channel?.alternatives?.[0];
  const words = (Array.isArray(alternative?.words) ? alternative!.words! : [])
    .filter((entry) => typeof entry?.start === 'number' && typeof entry?.end === 'number')
    .map((entry) => ({ text: String(entry.punctuated_word || entry.word || '').trim(), start: Math.max(0, entry.start!), end: Math.max(0, entry.end!), ...(typeof entry.speaker === 'number' ? { speakerId: `speaker_${entry.speaker}` } : {}) }))
    .filter((entry) => entry.text && entry.end >= entry.start)
    .sort((left, right) => left.start - right.start);
  return { transcript: String(alternative?.transcript || words.map((word) => word.text).join(' ')).trim(), words, languageCode: channel?.detected_language, provider: 'deepgram', modelId: DEEPGRAM_MODEL_ID };
};

const describeDeepgramFailure = (status: number, body: string, statusText: string): string => {
  const detail = body.trim() || statusText || 'Unknown provider error';
  if (status === 401 || status === 403) return `Deepgram rejected the API key (${status}): ${detail}`;
  if (status === 402) return `Deepgram says the account has no credit left (${status}): ${detail}`;
  if (status === 429) return `Deepgram is rate limiting this key (${status}): ${detail}`;
  if (status >= 500) return `Deepgram is temporarily unavailable (${status}): ${detail}`;
  return `Deepgram transcription failed (${status}): ${detail}`;
};

/**
 * Deepgram pre-recorded transcription (Nova-3) with word times and speakers.
 * Built from Deepgram's documented API; not yet run with a real key, so it is listed as unverified.
 */
export const transcribeWithDeepgram = async (audio: TranscriptionAudioInput, fetchImpl: typeof fetch = fetch, timeoutMs = 10 * 60_000): Promise<TimedTranscript> => {
  const key = typeof window !== 'undefined' ? window.localStorage.getItem(DEEPGRAM_KEY_STORAGE)?.trim() : '';
  if (!key) throw new Error('Add a Deepgram API key in Settings > Models. The Studio did not switch this transcription to another provider.');
  const mime = String(audio.mimeType || '').split(';')[0].trim().toLowerCase() || 'audio/wav';
  const binary = atob(audio.base64); const bytes = new Uint8Array(binary.length); for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const query = new URLSearchParams({ model: DEEPGRAM_MODEL_ID, smart_format: 'true', punctuate: 'true', diarize: 'true', detect_language: 'true' });
  for (const term of limitKeyTerms(audio.keyTerms)) query.append('keyterm', term);
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, Math.max(1, timeoutMs));
  const task = startTask({ label: 'Deepgram transcription', kind: 'audio', provider: 'deepgram', modelId: DEEPGRAM_MODEL_ID, message: 'Transcribing…', estimatedMs: 30_000, cancel: () => controller.abort(), cancelMessage: 'Transcription cancelled.' });
  try {
    const response = await fetchImpl(`https://api.deepgram.com/v1/listen?${query.toString()}`, { method: 'POST', headers: { Authorization: `Token ${key}`, 'Content-Type': mime }, body: bytes, signal: controller.signal });
    if (!response.ok) { const body = await response.text().catch(() => ''); throw new Error(describeDeepgramFailure(response.status, body, response.statusText)); }
    const result = normalizeDeepgramTranscript(await response.json() as DeepgramResponse);
    if (!result.transcript) throw new Error('Deepgram transcription returned no spoken words.');
    const duration = result.words.reduce((max, word) => Math.max(max, word.end), 0);
    recordUsage({ provider: 'deepgram', model: DEEPGRAM_MODEL_ID, kind: 'audio', units: Math.max(0.01, duration / 60), unitLabel: 'minute', note: 'Deepgram transcription', ...usageFields(audio.usage) });
    task.complete('Transcript ready');
    return result;
  } catch (error) {
    if (timedOut) { const timeoutError = new Error('Deepgram transcription timed out after 10 minutes. No provider fallback was attempted.'); task.fail(timeoutError); throw timeoutError; }
    if (controller.signal.aborted) task.cancel(); else task.fail(error);
    throw error;
  } finally { clearTimeout(timeout); }
};

const transcribeAskingTheService = async (audio: TranscriptionAudioInput): Promise<TimedTranscript> => {
  if (getTranscriptionProvider() === 'elevenlabs-scribe-v3') return transcribeWithScribe(audio);
  if (getTranscriptionProvider() === 'deepgram') return transcribeWithDeepgram(audio);
  if (getTranscriptionProvider() === 'local-whisper') return (await import('./localWhisper')).transcribeLocally(audio);
  const { transcribeAudioWithWordTimings: transcribeWithGemini } = await import('./geminiService.ts');
  const result = await transcribeWithGemini(audio); return { ...result, provider: 'gemini', modelId: 'gemini-3.1-flash-preview' };
};

/** Bumped whenever the offline reading changes so that kept answers made by the older reading are not reused: v3 = sherpa 2.x, v4 = repeated-sentence and repeated-word checks (APP-543, APP-553). */
export const LOCAL_WHISPER_READING_VERSION = 'v4';

/** The name a kept transcript is filed under: by provider, and for the offline reading also by model, reading version and language. */
export const transcriptModelKey = (provider: string, localModel: string, localLanguage: string): string =>
  provider === 'elevenlabs-scribe-v3' ? ELEVENLABS_SCRIBE_MODEL_ID : provider === 'deepgram' ? DEEPGRAM_MODEL_ID : provider === 'local-whisper' ? `whisper-${localModel}-int8-${LOCAL_WHISPER_READING_VERSION}${localLanguage ? `-${localLanguage}` : ''}` : 'gemini-3.1-flash-preview';

/**
 * What the selected provider heard in the audio. The same audio, provider, model and key terms are answered once and kept between sessions
 * (voiceAnswers.ts), so a clip that is transcribed again, after a restart or for another step of a dub, is not paid for twice. Where the app has
 * no database (a plain test) the service is asked every time, as before.
 */
export const transcribeAudioWithSelectedProvider = async (audio: TranscriptionAudioInput, options: { fresh?: boolean } = {}): Promise<TimedTranscript> => {
  if (typeof indexedDB === 'undefined') return transcribeAskingTheService(audio);
  let kept: typeof import('./voiceAnswersApp') | undefined;
  try { kept = await import('./voiceAnswersApp'); } catch { kept = undefined; }
  if (!kept) return transcribeAskingTheService(audio);
  const provider = getTranscriptionProvider();
  // The kept answer is by model and by language, so a transcript made with Whisper base is not reused for Whisper small, or for another language.
  // "v2" is the library the transcription reads on since 3.2.121 (the one before wrote Hindi with half its letters missing): older kept answers are not reused.
  const model = transcriptModelKey(provider, getLocalWhisperModel(), getLocalWhisperLanguage());
  return (await kept.rememberTranscript(audio, provider, model, () => transcribeAskingTheService(audio), options)).value;
};
