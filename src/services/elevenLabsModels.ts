// Which ElevenLabs model speaks the text: the models of the account that can speak (GET /v1/models, each with `can_do_text_to_speech`,
// `can_use_style` and the `languages` it lists, ElevenLabs' API reference read 2026-11-21), and a check that the model lists the language
// the text is written in, so credits are not spent on a voice that will read Gujarati as if it were something else.
// What the reference does not say, this file does not guess: how well a listed language is spoken (only the list is used, to warn), and
// which models take which voice settings (only `can_use_style` is used, to leave a mood's change of style and stability out).
// The language of a text is known from its writing: Gujarati letters are Gujarati, Devanagari is Hindi or Marathi; Latin letters say
// nothing (English, German and French look alike), so no warning is given for them.
// No browser imports: the key and fetch are passed in or read lazily, so this runs under node's test runner.
import { ELEVENLABS_API_BASE, ELEVENLABS_KEY_STORAGE } from './elevenLabsClone.ts';
import { LANGUAGES, dominantScript, type Language } from './voiceTranslate.ts';

/** The model the Voice page has always used. */
export const DEFAULT_SPEECH_MODEL = 'eleven_multilingual_v2';

/** The model for Gujarati: ElevenLabs lists the language only for Eleven v3 and later (its model page, read 2026-12-22). */
export const GUJARATI_SPEECH_MODEL = 'eleven_v3';

/** The model a text is spoken with: the chosen one, except that Gujarati is never sent to the default model, which reads it as another language. */
export const speechModelFor = (chosen: string | undefined, text: string): string => {
  const model = chosen?.trim() || DEFAULT_SPEECH_MODEL;
  return model === DEFAULT_SPEECH_MODEL && /[\u0A80-\u0AFF]/.test(text) ? GUJARATI_SPEECH_MODEL : model;
};

export type SpeechModel = {
  id: string;
  name: string;
  /** Language ids as ElevenLabs lists them ("en", "hi"), lower case, no region. */
  languages: string[];
  /** false = the model does not take a style setting (so a mood's change of stability and style is not sent). */
  canUseStyle?: boolean;
};

const baseLanguage = (code: string) => String(code || '').toLowerCase().split(/[-_]/)[0];

/** The models of GET /models that can speak and are open to everyone. */
export const speechModels = (json: unknown): SpeechModel[] => {
  const list = Array.isArray(json) ? json : [];
  return list.flatMap((entry): SpeechModel[] => {
    const record = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    if (record.can_do_text_to_speech !== true || record.requires_alpha_access === true || typeof record.model_id !== 'string' || !record.model_id.trim()) return [];
    const languages = (Array.isArray(record.languages) ? record.languages : [])
      .map((language) => baseLanguage(String((language && typeof language === 'object' ? (language as Record<string, unknown>).language_id : language) ?? '')))
      .filter(Boolean);
    const id = record.model_id.trim();
    return [{
      id,
      name: typeof record.name === 'string' && record.name.trim() ? record.name.trim() : id,
      languages: [...new Set(languages)],
      ...(typeof record.can_use_style === 'boolean' ? { canUseStyle: record.can_use_style } : {}),
    }];
  });
};

/** "Eleven Multilingual v2 · 29 languages". */
export const modelLabel = (model: SpeechModel): string => `${model.name}${model.languages.length ? ` · ${model.languages.length} languages` : ''}`;

/** The known languages written in the script most of the text is in; none for Latin letters and for text too short to tell. */
export const textLanguages = (text: string): Language[] => {
  const script = dominantScript(String(text || ''))?.script;
  if (!script || script === 'Latin') return [];
  return LANGUAGES.filter((language) => language.scripts.includes(script));
};

const listNames = (names: string[]) => names.join(' or ');

/**
 * A sentence when the model does not list the language of the text, with the models of the account that do, or null when it does, when
 * nothing can be said (Latin letters, a model whose list is unknown, short text) or when there is no model to ask.
 */
export const modelLanguageNote = (model: SpeechModel | undefined, text: string, models: SpeechModel[] = []): string | null => {
  if (!model || !model.languages.length) return null;
  const wanted = textLanguages(text);
  if (!wanted.length || wanted.some((language) => model.languages.includes(language.code))) return null;
  const names = listNames(wanted.map((language) => language.name));
  const others = models.filter((entry) => entry.id !== model.id && entry.languages.some((code) => wanted.some((language) => language.code === code)));
  const help = others.length
    ? `Models of your account that list ${names}: ${others.map((entry) => entry.name).join(', ')} (choose one under Model).`
    : `None of the models of your account lists ${names}: speak it with an Edge or Azure voice, then use Change voice to give it a character's voice.`;
  return `The ElevenLabs model "${model.name}" does not list ${names} (it lists ${model.languages.length} languages), so this text may be read wrongly. ${help}`;
};

export type ModelOptions = { apiKey?: string; fetchImpl?: typeof fetch; base?: string; timeoutMs?: number };

const storedKey = (): string => {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(ELEVENLABS_KEY_STORAGE) || '' : ''; } catch { return ''; }
};

const remembered = new Map<string, Promise<SpeechModel[]>>();

/** Forgets the remembered list (after a key change, and in tests). */
export const resetSpeechModels = () => remembered.clear();

/**
 * The speaking models of the account, read once per key. It never fails: with no key, no network or a refusal the list is empty, and the
 * page then uses the default model and gives no language note (a failed read is tried again next time).
 */
export const fetchSpeechModels = (options: ModelOptions = {}): Promise<SpeechModel[]> => {
  const key = String(options.apiKey ?? storedKey()).trim();
  const base = (options.base ?? ELEVENLABS_API_BASE).replace(/\/+$/, '');
  if (!key) return Promise.resolve([]);
  const memoryKey = `${base}|${key}`;
  const cached = !options.fetchImpl ? remembered.get(memoryKey) : undefined;
  if (cached) return cached;
  const job = (async (): Promise<SpeechModel[]> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000);
    try {
      const response = await (options.fetchImpl ?? fetch)(`${base}/models`, { method: 'GET', headers: { 'xi-api-key': key }, signal: controller.signal });
      if (!response.ok) return [];
      return speechModels(JSON.parse(await response.text()));
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  })();
  if (!options.fetchImpl) {
    remembered.set(memoryKey, job);
    job.then((list) => { if (!list.length && remembered.get(memoryKey) === job) remembered.delete(memoryKey); });
  }
  return job;
};
