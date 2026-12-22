/**
 * Which provider models are still offered, which ones stop and when, and what takes their place (plan 103, FIX-05).
 *
 * The one list the app follows for a model that its provider retires:
 * - the calls to Gemini and fal look here first, so a saved project that names a stopped model runs on its replacement;
 * - the model lists hide a model from its stop date on, and say so during the 30 days before;
 * - `modelLifecycle.test.ts` fails when the code names a model that has stopped, or a Gemini model that is not in this table.
 *
 * Rules: every date and replacement is read on the provider's own page (`source`), never guessed; `checked` is the day it was read.
 * Pure data, no imports, nothing is sent anywhere.
 */
export type ModelProvider = 'gemini' | 'fal' | 'elevenlabs';

export type ModelLifecycleEntry = {
  provider: ModelProvider;
  /** The name the provider's API takes. */
  id: string;
  label: string;
  /** Last day is the day before: from this date (YYYY-MM-DD) on the provider refuses or reroutes the model. Left out = no date announced. */
  stops?: string;
  /** The API name to use instead. Only set when the same request works for it, so the app can swap it on its own. */
  replacement?: string;
  /** What to tell the user to pick when the app cannot swap it on its own. */
  suggestion?: string;
  /** Ids this model has in the app's own model lists. */
  pageIds?: readonly string[];
  source: string;
  checked: string;
};

const GOOGLE = 'https://aistudio.google.com/docs/deprecations';
const FAL = 'https://fal.ai/changelog';
const ELEVEN = 'https://elevenlabs.io/docs/overview/models';
const CHECKED = '2026-12-23';

const gemini = (id: string, label: string, rest: Partial<ModelLifecycleEntry> = {}): ModelLifecycleEntry => ({ provider: 'gemini', id, label, source: GOOGLE, checked: CHECKED, ...rest });
const fal = (id: string, label: string, stops: string, rest: Partial<ModelLifecycleEntry> = {}): ModelLifecycleEntry => ({ provider: 'fal', id, label, stops, source: FAL, checked: CHECKED, ...rest });

/** The Gemini API names the app sends. Change a name here and nowhere else. */
export const GEMINI_MODEL = {
  video: 'gemini-omni-1.2-flash',
  image: 'gemini-3.1-flash-image',
  image21: 'gemini-nano-banana-2.1',
  image3: 'gemini-nano-banana-3',
  imagePro: 'gemini-3-pro-image',
  speech: 'gemini-3.8-flash-tts',
  live: 'gemini-live-1',
  embedding: 'gemini-embedding-2',
  embeddingText: 'gemini-embedding-001',
  textFlash: 'gemini-3.8-flash',
  textPro: 'gemini-3.1-pro-preview',
} as const;

export const MODEL_LIFECYCLE: readonly ModelLifecycleEntry[] = [
  // Gemini, in use.
  gemini(GEMINI_MODEL.video, 'Gemini Omni Flash 1.2'),
  gemini(GEMINI_MODEL.image, 'Nano Banana 2'),
  gemini(GEMINI_MODEL.image21, 'Nano Banana 2.1'),
  gemini(GEMINI_MODEL.image3, 'Nano Banana 3'),
  gemini(GEMINI_MODEL.imagePro, 'Gemini 3 Pro Image'),
  gemini(GEMINI_MODEL.speech, 'Gemini 3.8 Flash TTS'),
  gemini(GEMINI_MODEL.live, 'Gemini Live 1'),
  gemini(GEMINI_MODEL.embedding, 'Gemini Embedding 2'),
  gemini(GEMINI_MODEL.embeddingText, 'Gemini Embedding 1 (text)', { stops: '2028-05-14' }),
  gemini(GEMINI_MODEL.textFlash, 'Gemini 3.8 Flash'),
  gemini(GEMINI_MODEL.textPro, 'Gemini 3.1 Pro'),
  gemini('gemini-3.6-flash', 'Gemini 3.6 Flash'),
  gemini('gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite'),
  gemini('gemini-3-flash-preview', 'Gemini 3 Flash', { suggestion: 'Gemini 3.6 Flash' }),
  gemini('gemini-3.1-flash-lite-image', 'Nano Banana 2 Lite'),
  gemini('gemini-2.5-flash-image', 'Nano Banana', { stops: '2027-03-15', replacement: 'gemini-3.1-flash-lite-image' }),

  // Gemini, stopped.
  gemini('gemini-omni-1.1-flash', 'Gemini Omni Flash 1.1', { stops: '2026-12-10', replacement: GEMINI_MODEL.video }),
  gemini('gemini-3.1-flash-image-preview', 'Nano Banana 2 (preview)', { stops: '2026-06-25', replacement: GEMINI_MODEL.image }),
  gemini('gemini-3-pro-image-preview', 'Gemini 3 Pro Image (preview)', { stops: '2026-06-25', replacement: GEMINI_MODEL.imagePro }),
  gemini('gemini-2.5-flash-image-preview', 'Nano Banana (preview)', { stops: '2026-01-15', replacement: GEMINI_MODEL.image }),
  gemini('gemini-2.0-flash-preview-image-generation', 'Gemini 2.0 image', { stops: '2025-11-14', replacement: GEMINI_MODEL.image }),
  // Imagen takes a different request, so it cannot be swapped by name: generateImageWithNanoBanana3 sends Nano Banana 3 instead.
  gemini('imagen-4.0-generate-001', 'Imagen 4', { stops: '2026-08-17', suggestion: 'Nano Banana 3' }),
  // The speech request changed with 3.8, so this one is not swapped by name either.
  gemini('gemini-2.5-flash-preview-tts', 'Gemini 2.5 Flash TTS', { stops: '2027-01-30', suggestion: 'Gemini 3.8 Flash TTS' }),
  gemini('gemini-2.5-pro-preview-tts', 'Gemini 2.5 Pro TTS', { stops: '2027-01-30', suggestion: 'Gemini 3.8 Flash TTS' }),
  gemini('gemini-embedding-2-preview', 'Gemini Embedding 2 (preview)', { stops: '2026-11-06', replacement: GEMINI_MODEL.embedding }),
  gemini('gemini-2.5-flash-native-audio-preview-12-2025', 'Gemini 2.5 native audio', { stops: '2027-03-31', replacement: GEMINI_MODEL.live }),
  gemini('gemini-3-pro-preview', 'Gemini 3 Pro (preview)', { stops: '2026-03-09', replacement: GEMINI_MODEL.textPro }),
  gemini('gemini-2.5-pro', 'Gemini 2.5 Pro', { stops: '2026-12-01', replacement: GEMINI_MODEL.textFlash }),
  gemini('gemini-2.5-flash', 'Gemini 2.5 Flash', { stops: '2026-12-01', replacement: 'gemini-3.5-flash-lite' }),
  gemini('gemini-2.0-flash', 'Gemini 2.0 Flash', { stops: '2026-06-01', replacement: 'gemini-3.6-flash' }),
  // Named by the app until 4.0.2, but on neither Google's model page nor its deprecation page on 2026-12-23. No date is known: the day it was looked up stands in.
  gemini('gemini-3.1-flash-preview', 'Gemini 3.1 Flash', { stops: '2026-12-23', replacement: GEMINI_MODEL.textFlash }),

  // fal. Only models with a stop date are listed: fal's changelog names what is removed, not what stays.
  fal('fal-ai/creatify/aurora', 'Creatify Aurora', '2027-01-03', { suggestion: 'MiniMax H3 Max Lip Sync', pageIds: ['aurora-fal'], source: 'https://fal.ai/models/fal-ai/creatify/aurora' }),
  fal('mirelo-ai/sfx-v1.5/video-to-audio', 'Mirelo SFX 1.5', '2026-12-15', { suggestion: 'Mirelo SFX 2.0' }),
  // The model's own page answers "not found"; the changelog has no entry and so no date. The day it was looked up stands in.
  fal('fal-ai/luma-dream-machine/ray-2/reframe', 'Luma Ray 2 Reframe', '2026-12-23', { suggestion: 'MiniMax H3 Max Reframe', source: 'https://fal.ai/models/fal-ai/luma-dream-machine/ray-2/reframe' }),
  fal('fal-ai/topaz/upscale/image', 'Topaz image upscale', '2027-01-16', { suggestion: 'topaz/upscale/image/precision' }),
  fal('fal-ai/topaz/upscale/video', 'Topaz video upscale', '2027-01-16', { suggestion: 'topaz/upscale/video/generative' }),
  fal('fal-ai/elevenlabs/sound-effects/v2', 'ElevenLabs sound effects 2 (fal)', '2027-02-01', { suggestion: 'elevenlabs/sound-effects/v3' }),
  fal('fal-ai/gemini-3.1-flash-tts', 'Gemini 3.1 Flash TTS (fal)', '2026-12-18', { suggestion: 'google/gemini-3.8-flash-tts' }),

  // ElevenLabs.
  { provider: 'elevenlabs', id: 'eleven_voice_changer_v2', label: 'Voice Changer v2', source: ELEVEN, checked: CHECKED },
  { provider: 'elevenlabs', id: 'eleven_english_sts_v2', label: 'English v2', suggestion: 'Voice Changer v2', source: ELEVEN, checked: CHECKED },
  { provider: 'elevenlabs', id: 'eleven_text_to_sound_v2', label: 'Sound effects v2', stops: '2027-03-01', suggestion: 'eleven_text_to_sound_v3', source: ELEVEN, checked: CHECKED },
  { provider: 'elevenlabs', id: 'music_v1', label: 'Eleven Music v1', stops: '2027-01-31', suggestion: 'music_v2_5', source: ELEVEN, checked: CHECKED },
];

/** fal stops whole families of Wan 2.1 and 2.2 endpoints on 2027-01-04. Wan 2.7, 3.0 and later stay. */
const FAL_WAN_STOPS = '2027-01-04';
const FAL_WAN = /^fal-ai\/(krea-wan-14b|wan-(22-|alpha|ati|effects|flf2v|i2v|pro|t2v|fun-control|motion|move|vision-enhancer|trainer|vace)|wan\/v2\.2)/;

const byId = new Map(MODEL_LIFECYCLE.map((entry) => [entry.id, entry]));
const byPageId = new Map(MODEL_LIFECYCLE.flatMap((entry) => (entry.pageIds ?? []).map((id) => [id, entry] as const)));

/** What is known about an API name or one of the app's own model ids; null for a model this table says nothing about. */
export const modelLifecycle = (id: string): ModelLifecycleEntry | null => {
  const known = byId.get(id) ?? byPageId.get(id);
  if (known) return known;
  return FAL_WAN.test(id) ? fal(id, id, FAL_WAN_STOPS, { suggestion: 'Wan 2.7 or Wan 3.0' }) : null;
};

const stopTime = (entry: ModelLifecycleEntry): number => (entry.stops ? Date.parse(`${entry.stops}T00:00:00Z`) : Infinity);

/** The model's stop date has passed. */
export const isModelStopped = (id: string, now: Date = new Date()): boolean => {
  const entry = modelLifecycle(id);
  return Boolean(entry) && now.getTime() >= stopTime(entry!);
};

/** The name to send: the replacement once a model has stopped (followed to the end), else the same name. */
export const currentModelId = (id: string, now: Date = new Date()): string => {
  let current = id;
  for (let step = 0; step < 5; step += 1) {
    const next = isModelStopped(current, now) ? modelLifecycle(current)?.replacement : undefined;
    if (!next) return current;
    current = next;
  }
  return current;
};

export const STOP_WARNING_DAYS = 30;

const dateText = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** One sentence for a model that stops within 30 days or has stopped; null when there is nothing to say. */
export const modelStopNote = (id: string, now: Date = new Date()): string | null => {
  const entry = modelLifecycle(id);
  if (!entry?.stops) return null;
  const days = (stopTime(entry) - now.getTime()) / 86_400_000;
  if (days > STOP_WARNING_DAYS) return null;
  const next = entry.suggestion ?? (entry.replacement ? modelLifecycle(entry.replacement)?.label ?? entry.replacement : '');
  const use = next ? ` Use ${next} instead.` : '';
  return days > 0
    ? `${entry.label} stops working on ${dateText(entry.stops)}.${use}`
    : `${entry.label} is no longer offered by its provider.${use}`;
};

/** Throws before anything is sent when the provider has stopped the model and the app cannot swap it. */
export const assertModelRuns = (id: string, now: Date = new Date()): void => {
  if (isModelStopped(id, now)) throw new Error(`${modelStopNote(id, now)} Nothing was sent, so nothing was charged.`);
};

/** A model list without the stopped models. The one that is selected stays, so a saved project shows what it was made with. */
export const offeredModels = <T extends { id: string }>(models: readonly T[], selected?: string, now: Date = new Date()): T[] =>
  models.filter((model) => model.id === selected || !isModelStopped(model.id, now));
