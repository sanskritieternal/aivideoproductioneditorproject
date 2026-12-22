// Voice changer ("speech to speech") with ElevenLabs: a recording goes in and the same speech comes out in another voice,
// with the timing and delivery of the recording. The request follows ElevenLabs' API reference (read 2026-11-21):
// POST /v1/voice-changer/{voice_id} as multipart form data with a required `audio` file and optional `model_id` (default
// eleven_english_sts_v2), `voice_settings` (a JSON string), `seed`, `remove_background_noise` and `file_format`, with the
// query `output_format` (default mp3_44100_128); it answers audio/mpeg. A model can do it when GET /v1/models marks it
// `can_do_voice_conversion`, and every model lists its `languages`.
// What the reference does not say, this file does not guess: a limit on the length or size of the recording, and how well a
// language that a model lists is kept (only the list is used, to warn). The recording leaves this computer, so the page asks first.
// No browser imports: the key and fetch are passed in or read lazily, so this runs under node's test runner.
import { ELEVENLABS_API_BASE, ELEVENLABS_KEY_STORAGE, extractElevenLabsMessage } from './elevenLabsClone.ts';

/** ElevenLabs' own default for the voice changer; it is English. */
export const DEFAULT_CONVERSION_MODEL = 'eleven_voice_changer_v2';

export class ConvertError extends Error {
  code: string;
  status?: number;
  constructor(message: string, code: string, status?: number) { super(message); this.name = 'ConvertError'; this.code = code; this.status = status; }
}

export type ConvertInput = {
  /** The ElevenLabs voice the recording is changed into. */
  voiceId: string;
  /** The recording: the speech whose words, timing and delivery are kept. */
  audio: Uint8Array;
  mimeType?: string;
  fileName?: string;
  modelId?: string;
  /** ElevenLabs' own noise removal on the recording. Off by default: it can make a clean recording worse. */
  removeBackgroundNoise?: boolean;
  seed?: number;
};

export type ConvertRequest = { url: string; headers: Record<string, string>; form: FormData };

const storedKey = (): string => {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(ELEVENLABS_KEY_STORAGE) || '' : ''; } catch { return ''; }
};

/** The request, or a ConvertError saying what is wrong with the input. The key goes in the header only. */
export const buildConvertRequest = (input: ConvertInput, apiKey: string, base: string = ELEVENLABS_API_BASE): ConvertRequest => {
  const voiceId = String(input.voiceId || '').trim();
  if (!voiceId) throw new ConvertError('Choose the voice the recording should be changed into.', 'BAD_INPUT');
  if (!input.audio?.length) throw new ConvertError('There is no audio to change.', 'BAD_INPUT');
  const key = String(apiKey || '').trim();
  if (!key) throw new ConvertError('Add your ElevenLabs key in Settings first.', 'NO_KEY');
  const form = new FormData();
  form.append('audio', new Blob([input.audio as BlobPart], { type: input.mimeType || 'audio/mpeg' }), input.fileName || 'recording.mp3');
  form.append('model_id', input.modelId?.trim() || DEFAULT_CONVERSION_MODEL);
  if (input.removeBackgroundNoise) form.append('remove_background_noise', 'true');
  if (Number.isInteger(input.seed)) form.append('seed', String(input.seed));
  return { url: `${base.replace(/\/+$/, '')}/voice-changer/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, headers: { 'xi-api-key': key }, form };
};

// --- Which model ---------------------------------------------------------------------------------------------------

export type ConversionModel = { id: string; name: string; /** Language ids as ElevenLabs lists them ("en", "hi"), lower case. */ languages: string[] };

const baseLanguage = (code: string) => String(code || '').toLowerCase().split(/[-_]/)[0];

/** The models of GET /v1/models that can change a voice and are open to everyone. */
export const conversionModels = (json: unknown): ConversionModel[] => {
  const list = Array.isArray(json) ? json : [];
  return list.flatMap((entry): ConversionModel[] => {
    const record = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    if (record.can_do_voice_conversion !== true || record.requires_alpha_access === true || typeof record.model_id !== 'string' || !record.model_id.trim()) return [];
    const languages = (Array.isArray(record.languages) ? record.languages : [])
      .map((language) => baseLanguage(String((language && typeof language === 'object' ? (language as Record<string, unknown>).language_id : language) ?? '')))
      .filter(Boolean);
    return [{ id: record.model_id.trim(), name: typeof record.name === 'string' && record.name.trim() ? record.name.trim() : record.model_id.trim(), languages: [...new Set(languages)] }];
  });
};

/**
 * The model to use: one that lists the language of the recording (the one with the most languages when several do), else the one
 * with the most languages, else ElevenLabs' default. `listed` is false when no model could be read, so the default is a guess.
 */
export const chooseConversionModel = (models: ConversionModel[], language?: string): ConversionModel & { listed: boolean } => {
  if (!models.length) return { id: DEFAULT_CONVERSION_MODEL, name: DEFAULT_CONVERSION_MODEL, languages: [], listed: false };
  const wanted = baseLanguage(language || '');
  const most = (list: ConversionModel[]) => list.reduce((best, model) => (model.languages.length > best.languages.length ? model : best), list[0]);
  const supporting = wanted ? models.filter((model) => model.languages.includes(wanted)) : [];
  return { ...most(supporting.length ? supporting : models), listed: true };
};

/** A sentence when the chosen model does not list the language of the recording, or ''. */
export const conversionLanguageWarning = (model: ConversionModel & { listed?: boolean }, language?: string): string => {
  const wanted = baseLanguage(language || '');
  if (!wanted) return '';
  if (model.listed === false) return 'ElevenLabs\' model list could not be read, so its default voice changer model (English) is used. Another language may come out wrong; listen before using it.';
  if (!model.languages.length || model.languages.includes(wanted)) return '';
  return `The voice changer model "${model.name}" does not list the language "${wanted}" (it lists ${model.languages.length}). The result may sound wrong; listen before using it.`;
};

// --- Failures --------------------------------------------------------------------------------------------------------

const PLAN_WORDS = /subscription|plan\b|upgrade|tier|can_not_use|not available (on|for) your/i;

/** A failure in plain words, with what to do. */
export const explainConvertFailure = (status: number, bodyText: string): string => {
  const said = extractElevenLabsMessage(bodyText);
  const tail = said ? ` ElevenLabs said: ${said}` : '';
  const body = String(bodyText || '').slice(0, 2000);
  if (status === 401) return `ElevenLabs refused the key (HTTP 401). Check your ElevenLabs key in Settings.${tail}`;
  if (status === 402 || PLAN_WORDS.test(body)) return `Your ElevenLabs plan or credits do not allow this (HTTP ${status}). The voice changer needs credits and a plan that includes it.${tail}`;
  if (status === 403) return `ElevenLabs refused the request (HTTP 403). The key may lack access to the voice changer or to this voice.${tail}`;
  if (status === 404) return `ElevenLabs does not know this voice (HTTP 404). Use a voice of your own ElevenLabs account or its library.${tail}`;
  if (status === 400 || status === 422) return `ElevenLabs could not change this recording (HTTP ${status}). Check the voice and that the recording holds clear speech.${tail}`;
  if (status === 413) return 'The recording is too large for ElevenLabs (HTTP 413). Use a shorter clip.';
  if (status === 429) return 'ElevenLabs is rate-limiting this key (HTTP 429). Wait a minute and try again.';
  if (status >= 500) return `ElevenLabs had a problem (HTTP ${status}). Try again later.${tail}`;
  return `ElevenLabs answered HTTP ${status}.${tail}`;
};

// --- Calls -----------------------------------------------------------------------------------------------------------

export type ConvertOptions = { apiKey?: string; fetchImpl?: typeof fetch; base?: string; timeoutMs?: number };

const send = async (doFetch: typeof fetch, url: string, init: RequestInit, timeoutMs: number): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await doFetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new ConvertError(`ElevenLabs did not answer within ${Math.round(timeoutMs / 1000)} seconds. The credits may still have been used; check your ElevenLabs account before trying again.`, 'TIMEOUT');
    throw new ConvertError(`Could not reach ElevenLabs (${error instanceof Error ? error.message : String(error)}). Check your internet connection.`, 'NETWORK');
  } finally {
    clearTimeout(timer);
  }
};

/** Sends the recording and returns the audio of the new voice. Only the direct key is used. Every failure is a ConvertError that says what to do. */
export const convertWithElevenLabs = async (input: ConvertInput, options: ConvertOptions = {}): Promise<{ bytes: Uint8Array; mimeType: string }> => {
  const request = buildConvertRequest(input, options.apiKey ?? storedKey(), options.base);
  const response = await send(options.fetchImpl ?? fetch, request.url, { method: 'POST', headers: request.headers, body: request.form }, options.timeoutMs ?? 300_000);
  if (!response.ok) throw new ConvertError(explainConvertFailure(response.status, await response.text().catch(() => '')), `HTTP_${response.status}`, response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length) throw new ConvertError('ElevenLabs answered without audio, so nothing was made.', 'NO_AUDIO');
  return { bytes, mimeType: response.headers.get('content-type')?.split(';')[0].trim() || 'audio/mpeg' };
};

let modelCache: { key: string; base: string; models: Promise<ConversionModel[]> } | null = null;

/** The voice changer models of the account (read once, then remembered for the session). */
export const fetchConversionModels = (options: ConvertOptions = {}): Promise<ConversionModel[]> => {
  const key = String(options.apiKey ?? storedKey()).trim();
  const base = (options.base ?? ELEVENLABS_API_BASE).replace(/\/+$/, '');
  if (!key) return Promise.reject(new ConvertError('Add your ElevenLabs key in Settings first.', 'NO_KEY'));
  if (modelCache && modelCache.key === key && modelCache.base === base && !options.fetchImpl) return modelCache.models;
  const models = (async () => {
    const response = await send(options.fetchImpl ?? fetch, `${base}/models`, { method: 'GET', headers: { 'xi-api-key': key } }, options.timeoutMs ?? 60_000);
    if (!response.ok) throw new ConvertError(explainConvertFailure(response.status, await response.text().catch(() => '')), `HTTP_${response.status}`, response.status);
    let json: unknown;
    try { json = JSON.parse(await response.text()); } catch { json = undefined; }
    return conversionModels(json);
  })();
  if (!options.fetchImpl) {
    modelCache = { key, base, models };
    models.catch(() => { if (modelCache?.models === models) modelCache = null; });
  }
  return models;
};

/** Forgets the remembered model list (after a key change, and in tests). */
export const resetConversionModels = () => { modelCache = null; };
