/** Starting providers for new projects. Saved project and manual model choices take precedence. */
import {
  IMAGE_DEFAULT_MODELS,
  VIDEO_DEFAULT_MODELS,
  MODEL_CAPABILITY_RECORDS,
  findModelCapability,
} from './modelCapabilityRegistry.ts';
import { normalizeProviderId } from './modelProviderRegistry.ts';
import { VOICE_DEFAULT_CHOICES, type VoiceEngineId } from './voiceDefaults.ts';
import { getConfiguredProviderIds, resolveAppWideProvider, type PreferredWorkflow } from './appWidePreferredProvider.ts';
import { isCustomVideoAdapterReady } from './customVideoAdapter.ts';
import { CUSTOM_ENDPOINT_PREFIX, defaultEndpointChoiceId, isEndpointModelId } from './customEndpoints.ts';

// A fresh install with only VEO Studio connected — no Gemini/FAL/Replicate/xAI/local key at
// all — still defaulted new image/video jobs to Gemini (the hardcoded `baseDefaults` below),
// so the very first generation failed outright with a raw provider error instead of using the
// one thing that was actually configured. Only kicks in when VEO Studio is the *sole*
// configured provider, so it never second-guesses someone who has set up anything else
// (including Gemini through a path getConfiguredProviderIds can't see, like AI Studio).
// Only providers that can make images or video count against it. A local text model or a
// voice key says nothing about where images and video should come from.
const MEDIA_PROVIDER_IDS = new Set(['gemini', 'fal', 'replicate', 'xai']);
const onlyVeoStudioConfigured = (): boolean =>
  isCustomVideoAdapterReady() && [...getConfiguredProviderIds()].every((id) => !MEDIA_PROVIDER_IDS.has(id));

export { IMAGE_DEFAULT_MODELS, VIDEO_DEFAULT_MODELS } from './modelCapabilityRegistry.ts';
export type AiDefaultMode = 'gemini' | 'auto';
export type TextProviderDefault = 'gemini' | 'local';
export type ImageProviderDefault = 'auto' | 'gemini' | 'fal' | 'replicate' | 'xai' | 'machgen' | 'local' | 'custom';
export type VideoProviderDefault = 'auto' | 'gemini' | 'fal' | 'replicate' | 'xai' | 'machgen' | 'local' | 'custom';
export type VoiceProviderDefault = VoiceEngineId;
export type MusicProviderDefault = 'lyria2' | 'sonauto-v3' | 'eleven-music';
/** Whose key each music choice needs. */
export const MUSIC_KEY_PROVIDER: Readonly<Record<MusicProviderDefault, 'replicate' | 'sonauto' | 'elevenlabs'>> = { lyria2: 'replicate', 'sonauto-v3': 'sonauto', 'eleven-music': 'elevenlabs' };

export type AiProviderDefaults = {
  text: TextProviderDefault;
  image: ImageProviderDefault;
  video: VideoProviderDefault;
  voice: VoiceProviderDefault;
  music: MusicProviderDefault;
};

export type { DefaultModelOption } from './modelCapabilityRegistry.ts';

/** A model of an added endpoint, as a picker stores it. */
export type EndpointModelId = `ep-${string}`;
export type AiModelDefaults = { image: string; video: string; voice: string };
export const DEFAULT_ELEVENLABS_VOICE_MODEL = 'eleven_multilingual_v2';
const MODEL_STORAGE_KEY = 'ai_model_defaults_v1';

const STORAGE_KEY = 'ai_provider_defaults_v1';
const LEGACY_STORAGE_KEY = 'ai_default_mode_v1';
const defaultChangeListeners = new Set<() => void>();

export const subscribeAiProviderDefaults = (listener: () => void): (() => void) => {
  defaultChangeListeners.add(listener);
  return () => { defaultChangeListeners.delete(listener); };
};

const notifyAiProviderDefaultsChanged = (): void => {
  for (const listener of defaultChangeListeners) listener();
};

const choices: { [K in keyof AiProviderDefaults]: readonly AiProviderDefaults[K][] } = {
  text: ['gemini', 'local'],
  image: ['auto', 'gemini', 'fal', 'replicate', 'xai', 'machgen', 'local', 'custom'],
  video: ['auto', 'gemini', 'fal', 'replicate', 'xai', 'machgen', 'local', 'custom'],
  voice: VOICE_DEFAULT_CHOICES.map((choice) => choice.id),
  music: ['lyria2', 'sonauto-v3', 'eleven-music'],
};

const baseDefaults: AiProviderDefaults = {
  text: 'gemini', image: 'gemini', video: 'gemini', voice: 'elevenlabs', music: 'lyria2',
};

export const getAiProviderDefaults = (): AiProviderDefaults => {
  if (typeof window === 'undefined') return { ...baseDefaults };
  try {
    const legacyAuto = window.localStorage.getItem(LEGACY_STORAGE_KEY) === 'auto';
    const fallback: AiProviderDefaults = legacyAuto ? { ...baseDefaults, image: 'auto', video: 'auto' } : baseDefaults;
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') as Partial<AiProviderDefaults>;
    return {
      text: choices.text.includes(stored.text as TextProviderDefault) ? stored.text! : fallback.text,
      image: choices.image.includes(stored.image as ImageProviderDefault) ? stored.image! : fallback.image,
      video: choices.video.includes(stored.video as VideoProviderDefault) ? stored.video! : fallback.video,
      voice: choices.voice.includes(stored.voice as VoiceProviderDefault) ? stored.voice! : fallback.voice,
      music: choices.music.includes(stored.music as MusicProviderDefault) ? stored.music! : fallback.music,
    };
  } catch { return { ...baseDefaults }; }
};

export const setAiProviderDefaults = (defaults: AiProviderDefaults): void => {
  if (typeof window === 'undefined') return;
  const safe = Object.fromEntries(
    (Object.keys(choices) as Array<keyof AiProviderDefaults>).map((key) => [key, choices[key].includes(defaults[key] as never) ? defaults[key] : baseDefaults[key]]),
  ) as AiProviderDefaults;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
    notifyAiProviderDefaultsChanged();
  }
  catch { /* storage unavailable */ }
};

/**
 * The models of one provider that the Make Image or Make Video page can run, which is every model of the Models page for that
 * provider and not only the short list the provider presets are built from (APP-441). The page's own id is what is saved.
 */
const workspaceRecords = (media: 'image' | 'video', provider: string) => {
  const entry = media === 'image' ? 'image-workspace' : 'video-workspace';
  return MODEL_CAPABILITY_RECORDS.filter((record) =>
    record.media === media && record.entryPoints.includes(entry) && Boolean(record.aliases[entry]?.length)
    && normalizeProviderId(record.availability.providerSetting || record.provider) === provider);
};

/** The id the Project hub knows for a model chosen as the default, when it knows it at all. */
const hubAliasFor = (media: 'image' | 'video', id: string | undefined): string | undefined => {
  if (!id) return undefined;
  const entry = media === 'image' ? 'image-workspace' : 'video-workspace';
  return MODEL_CAPABILITY_RECORDS.find((record) => record.media === media && record.aliases[entry]?.includes(id))?.aliases['project-hub']?.[0];
};

/** A model of that provider that the page can run, or, under "custom", a model of an added endpoint. */
const isDefaultModel = (media: 'image' | 'video', id: string | undefined, provider: string): boolean =>
  (media === 'image' ? IMAGE_DEFAULT_MODELS : VIDEO_DEFAULT_MODELS).some((option) => option.id === id && option.provider === provider)
  || (provider === 'custom' && isEndpointModelId(id, media))
  || (Boolean(id) && provider !== 'custom' && provider !== 'auto'
    && workspaceRecords(media, provider).some((record) => record.aliases[media === 'image' ? 'image-workspace' : 'video-workspace']?.includes(id!)));

/** The voice default's model: the ElevenLabs speech model, or, under "custom", a voice endpoint model of the user's (APP-463). */
const isDefaultVoiceModel = (provider: VoiceProviderDefault, value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 100
  && (provider === 'elevenlabs' ? !value.trim().startsWith(CUSTOM_ENDPOINT_PREFIX) : provider === 'custom' && isEndpointModelId(value.trim(), 'audio'));

export const getAiModelDefaults = (): AiModelDefaults => {
  if (typeof window === 'undefined') return { image: '', video: '', voice: '' };
  try {
    const stored = JSON.parse(window.localStorage.getItem(MODEL_STORAGE_KEY) || '{}') as Partial<AiModelDefaults>;
    const providers = getAiProviderDefaults();
    return {
      image: isDefaultModel('image', stored?.image, providers.image) ? stored.image! : '',
      video: isDefaultModel('video', stored?.video, providers.video) ? stored.video! : '',
      voice: isDefaultVoiceModel(providers.voice, stored?.voice) ? stored.voice!.trim() : '',
    };
  } catch { return { image: '', video: '', voice: '' }; }
};

export const setAiModelDefaults = (defaults: AiModelDefaults): void => {
  if (typeof window === 'undefined') return;
  const providers = getAiProviderDefaults();
  const safe: AiModelDefaults = {
    image: isDefaultModel('image', defaults.image, providers.image) ? defaults.image : '',
    video: isDefaultModel('video', defaults.video, providers.video) ? defaults.video : '',
    voice: isDefaultVoiceModel(providers.voice, defaults.voice) ? defaults.voice.trim() : '',
  };
  try {
    window.localStorage.setItem(MODEL_STORAGE_KEY, JSON.stringify(safe));
    notifyAiProviderDefaultsChanged();
  }
  catch { /* storage unavailable */ }
};

export const getAiDefaultMode = (): AiDefaultMode => {
  const { image, video } = getAiProviderDefaults();
  return image === 'auto' && video === 'auto' ? 'auto' : 'gemini';
};

export const setAiDefaultMode = (mode: AiDefaultMode): void => {
  const defaults = getAiProviderDefaults();
  setAiProviderDefaults({ ...defaults, image: mode === 'auto' ? 'auto' : 'gemini', video: mode === 'auto' ? 'auto' : 'gemini' });
};

const resolvePreferredDefault = <T extends string>(workflow: PreferredWorkflow, fallbackProvider: string, fallbackModelId: T, entryPoint: 'settings' | 'project-hub'): T => {
  const resolution = resolveAppWideProvider({ workflow, fallbackProvider, fallbackModelId, configuredProviders: getConfiguredProviderIds() });
  if (resolution.source !== 'preferred-provider') return fallbackModelId;
  const record = findModelCapability(resolution.modelId) || findModelCapability(resolution.modelId, 'settings');
  return (record?.aliases[entryPoint]?.[0] || resolution.modelId) as T;
};

export const getDefaultImageModel = () => {
  // Choosing "Custom endpoint" or "Custom" video is an explicit pick, which the VEO-only shortcut must not replace.
  if (onlyVeoStudioConfigured() && getAiProviderDefaults().image !== 'custom') return resolvePreferredDefault('image', 'custom', 'veo-studio-image', 'settings');
  const providers = getAiProviderDefaults();
  if (providers.image === 'custom') return (getAiModelDefaults().image || defaultEndpointChoiceId('image') || 'auto') as EndpointModelId | 'auto';
  const providerFallback = ({
  auto: 'auto', gemini: 'gemini-pro', fal: 'seedream-v5-pro-fal', replicate: 'flux-pro', xai: 'grok-image', machgen: 'machgen-flux2-dev', local: 'flux-3-klein-local',
  } as const)[providers.image];
  // A model the Models page lists is the page's own id; the cast keeps the narrow type the pages already use.
  const fallback = ((getAiModelDefaults().image || undefined) as typeof providerFallback | undefined) || providerFallback;
  return resolvePreferredDefault('image', providers.image, fallback, 'settings');
};

export const getDefaultHubImageModel = () => {
  // As on Make Image, an explicit "Custom endpoint" pick is not replaced by the VEO Studio-only shortcut.
  if (onlyVeoStudioConfigured() && getAiProviderDefaults().image !== 'custom') return resolvePreferredDefault('image', 'custom', 'veo-studio-image', 'project-hub');
  const providers = getAiProviderDefaults();
  if (providers.image === 'custom') {
    const chosen = getAiModelDefaults().image || defaultEndpointChoiceId('image');
    if (isEndpointModelId(chosen, 'image')) return chosen as EndpointModelId;
    if (onlyVeoStudioConfigured()) return resolvePreferredDefault('image', 'custom', 'veo-studio-image', 'project-hub');
  }
  const providerFallback = ({
  auto: 'auto', gemini: 'gemini-pro', fal: 'seedream-v5-pro-fal', replicate: 'flux-pro', xai: 'grok-image', machgen: 'machgen-flux2-dev', local: 'flux-3-klein-local', custom: 'auto',
  } as const)[providers.image];
  // A model the Models page lists is the page's own id; the cast keeps the narrow type the pages already use.
  const fallback = ((hubAliasFor('image', getAiModelDefaults().image)) as typeof providerFallback | undefined) || providerFallback;
  return resolvePreferredDefault('image', providers.image, fallback, 'project-hub');
};

export const getDefaultVideoModel = () => {
  if (onlyVeoStudioConfigured() && getAiProviderDefaults().video !== 'custom') return resolvePreferredDefault('video', 'custom', 'custom-video', 'settings');
  const providers = getAiProviderDefaults();
  if (providers.video === 'custom') {
    const chosen = getAiModelDefaults().video;
    if (isEndpointModelId(chosen, 'video')) return chosen as EndpointModelId;
    const added = defaultEndpointChoiceId('video');
    if (!chosen && added && !isCustomVideoAdapterReady()) return added as EndpointModelId;
  }
  const providerFallback = ({
  auto: 'auto', gemini: 'gemini-omni', fal: 'seedance-25-t2v-fal', replicate: 'veo-fast', xai: 'grok-video', machgen: 'machgen-minimax-h3-turbo', local: 'ltx-23-local', custom: 'custom-video',
  } as const)[providers.video];
  // A model the Models page lists is the page's own id; the cast keeps the narrow type the pages already use.
  const fallback = ((getAiModelDefaults().video || undefined) as typeof providerFallback | undefined) || providerFallback;
  return resolvePreferredDefault('video', providers.video, fallback, 'settings');
};

export const getDefaultHubVideoModel = () => {
  if (onlyVeoStudioConfigured() && getAiProviderDefaults().video !== 'custom') return resolvePreferredDefault('video', 'custom', 'custom-video', 'project-hub');
  const providers = getAiProviderDefaults();
  if (providers.video === 'custom') {
    const chosen = getAiModelDefaults().video;
    if (isEndpointModelId(chosen, 'video')) return chosen as EndpointModelId;
    const added = defaultEndpointChoiceId('video');
    if (!chosen && added && !isCustomVideoAdapterReady()) return added as EndpointModelId;
  }
  const providerFallback = ({
  auto: 'auto', gemini: 'gemini-omni', fal: 'seedance-25-t2v-fal', replicate: 'veo-fast', xai: 'grok-video', machgen: 'auto', local: 'ltx-23-local', custom: 'custom-video',
  } as const)[providers.video];
  // A model the Models page lists is the page's own id; the cast keeps the narrow type the pages already use.
  const fallback = ((hubAliasFor('video', getAiModelDefaults().video)) as typeof providerFallback | undefined) || providerFallback;
  return resolvePreferredDefault('video', providers.video, fallback, 'project-hub');
};

/**
 * Whether new pictures or clips already start on a model of this saved endpoint. An endpoint's own "Default model" is only the model a
 * picker starts with once the app default for that kind is "Custom endpoint" (Settings, Defaults), so the endpoint form asks (APP-1127).
 */
export const isEndpointAppDefault = (media: 'image' | 'video', endpointId: string): boolean => {
  if (getAiProviderDefaults()[media] !== 'custom') return false;
  const chosen = getAiModelDefaults()[media] || defaultEndpointChoiceId(media) || '';
  return chosen.startsWith(`${endpointId}/`);
};

/** Make one saved endpoint model the app default for new pictures or clips: the same two settings the Defaults tab writes. */
export const makeEndpointModelAppDefault = (media: 'image' | 'video', choiceId: string): boolean => {
  if (!isEndpointModelId(choiceId, media)) return false;
  setAiProviderDefaults({ ...getAiProviderDefaults(), [media]: 'custom' });
  setAiModelDefaults({ ...getAiModelDefaults(), [media]: choiceId });
  return getAiProviderDefaults()[media] === 'custom' && getAiModelDefaults()[media] === choiceId;
};

export const getDefaultVoiceModel = (): string => getAiModelDefaults().voice || DEFAULT_ELEVENLABS_VOICE_MODEL;
