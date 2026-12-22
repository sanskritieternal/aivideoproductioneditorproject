/**
 * Provider layer of the shared model registry (plan 49, APP-280).
 *
 * `modelCapabilityRegistry.ts` says what each MODEL can do. This file says who
 * SERVES it: the provider's kind, where its API key is kept and which media it
 * covers. A model can have more than one route (direct, or through an
 * aggregator such as fal, Replicate or OpenRouter); see `getModelRoutes`.
 *
 * Nothing here changes how a model is called. It only describes providers so
 * the Models page and the shared picker can list, filter and explain them.
 */
import type { ModelCapabilityRecord, ModelMediaKind, ModelRoute } from './modelCapabilityRegistry.ts';

export type { ModelRoute };

export type ModelProviderKind = 'direct' | 'aggregator' | 'local' | 'agent' | 'custom';

export type ModelProviderRecord = {
  /** Stable lower-case id. Never reuse for another provider. */
  id: string;
  label: string;
  kind: ModelProviderKind;
  /** Media this provider is wired for in the Studio (or will be, when `planned`). */
  media: readonly ModelMediaKind[];
  /** localStorage key that holds the API key, when the provider uses one. */
  keyStorage?: string;
  /** The provider works without a key (a custom endpoint on this computer or network). */
  keyOptional?: boolean;
  /** Default API base URL, for providers called over HTTP with a key. For `openai-compatible` it is the API root (with the version path), without a trailing slash. */
  baseUrl?: string;
  /** How text is requested. Only `openai-compatible` (POST {baseUrl}/chat/completions with a Bearer key) is built. */
  protocol?: 'openai-compatible';
  /** `integrated` = at least one model runs through it. `planned` = listed only. */
  status: 'integrated' | 'planned';
  /** Other spellings seen in records and saved settings. */
  aliases?: readonly string[];
  notes?: string;
};

export const BUILTIN_PROVIDERS: readonly ModelProviderRecord[] = [
  { id: 'auto', label: 'Auto routing', kind: 'direct', media: ['image', 'video'], status: 'integrated', notes: 'The Studio picks the model for the shot.' },
  { id: 'gemini', label: 'Google Gemini', kind: 'direct', media: ['text', 'image', 'video', 'voice', 'transcription'], keyStorage: 'gemini_api_key', status: 'integrated', aliases: ['google', 'google ai', 'gemini api'] },
  { id: 'fal', label: 'fal', kind: 'aggregator', media: ['image', 'video', '3d'], keyStorage: 'fal_api_key', status: 'integrated', aliases: ['fal.ai'] },
  { id: 'replicate', label: 'Replicate', kind: 'aggregator', media: ['image', 'video', 'voice', 'music'], keyStorage: 'replicate_api_key', status: 'integrated' },
  { id: 'xai', label: 'xAI Grok', kind: 'direct', media: ['text', 'image', 'video'], keyStorage: 'xai_api_key', baseUrl: 'https://api.x.ai/v1', protocol: 'openai-compatible', status: 'integrated', aliases: ['x.ai', 'grok'] },
  { id: 'runway', label: 'Runway', kind: 'direct', media: ['video'], keyStorage: 'runway_api_key', status: 'integrated' },
  { id: 'ltx', label: 'LTX', kind: 'direct', media: ['video'], keyStorage: 'ltx_api_key', status: 'integrated' },
  { id: 'elevenlabs', label: 'ElevenLabs', kind: 'direct', media: ['voice', 'transcription', 'music', 'sound'], keyStorage: 'elevenlabs_api_key', status: 'integrated' },
  { id: 'sarvam', label: 'Sarvam', kind: 'direct', media: ['voice'], keyStorage: 'sarvam_api_key', baseUrl: 'https://api.sarvam.ai', status: 'integrated', notes: 'Bulbul v3: speech in ten Indian languages and Indian English, on the Voice page. Not run with a real key yet.' },
  { id: 'sonauto', label: 'Sonauto', kind: 'direct', media: ['music'], keyStorage: 'sonauto_api_key', status: 'integrated' },
  { id: 'sonilo', label: 'Sonilo', kind: 'direct', media: ['music', 'sound'], keyStorage: 'sonilo_api_key', status: 'integrated' },
  { id: 'minimax', label: 'MiniMax', kind: 'aggregator', media: ['voice'], keyStorage: 'replicate_api_key', status: 'integrated', notes: 'Runs through Replicate today, so it uses the Replicate key.' },
  { id: 'worldlabs', label: 'World Labs', kind: 'direct', media: ['world'], keyStorage: 'worldlabs_api_key', status: 'integrated', aliases: ['world labs'] },
  { id: 'higgsfield', label: 'Higgsfield', kind: 'direct', media: ['image', 'video'], keyStorage: 'higgsfield_api_key', status: 'integrated' },
  { id: 'machgen', label: 'MachGen', kind: 'direct', media: ['video'], keyStorage: 'machgen_api_key', status: 'integrated' },
  { id: 'byteplus', label: 'BytePlus ModelArk', kind: 'direct', media: ['video'], keyStorage: 'byteplus_api_key', baseUrl: 'https://ark.ap-southeast.bytepluses.com/api/v3', status: 'planned', aliases: ['modelark', 'byteplus modelark', 'seedance'], notes: 'Seedance 2.5 on BytePlus. Key card and request builder exist, built from BytePlus public docs and never run with a real key; Make Video does not offer it yet.' },
  { id: 'veo-studio', label: 'VEO Studio', kind: 'custom', media: ['image', 'video'], status: 'integrated', aliases: ['veo studio'], notes: 'Saved local VEO Studio API connection.' },
  { id: 'custom', label: 'Custom self-hosted video', kind: 'custom', media: ['video'], status: 'integrated' },
  { id: 'local', label: 'Local (ComfyUI, local server)', kind: 'local', media: ['text', 'image', 'video', 'voice'], status: 'integrated', aliases: ['studio', 'comfyui', 'local-server', 'draw things'] },
  { id: 'codex', label: 'Codex CLI', kind: 'agent', media: ['text'], status: 'integrated' },
  { id: 'gemini-cli', label: 'Gemini CLI', kind: 'agent', media: ['text'], status: 'integrated' },
  { id: 'openai-api', label: 'OpenAI (API)', kind: 'direct', media: ['text'], keyStorage: 'openai_api_key', baseUrl: 'https://api.openai.com/v1', protocol: 'openai-compatible', status: 'integrated', aliases: ['gpt', 'openai api'] },
  { id: 'anthropic', label: 'Anthropic Claude', kind: 'direct', media: ['text'], keyStorage: 'anthropic_api_key', baseUrl: 'https://api.anthropic.com/v1', protocol: 'openai-compatible', status: 'integrated', aliases: ['claude'], notes: 'Uses Anthropic\'s OpenAI-compatible endpoint. Anthropic describes it as a compatibility layer, so tool calling may be limited; the Claude Code agent in Local agents remains the full route.' },
  { id: 'openrouter', label: 'OpenRouter', kind: 'aggregator', media: ['text'], keyStorage: 'openrouter_api_key', baseUrl: 'https://openrouter.ai/api/v1', protocol: 'openai-compatible', status: 'integrated', notes: 'One key for many text models (Llama, Gemini, Claude, GPT, DeepSeek, Qwen and more). Use "Fetch models" to list the ones your key can use.' },
  { id: 'deepseek', label: 'DeepSeek', kind: 'direct', media: ['text'], keyStorage: 'deepseek_api_key', baseUrl: 'https://api.deepseek.com/v1', protocol: 'openai-compatible', status: 'integrated' },
  { id: 'moonshot', label: 'Kimi (Moonshot)', kind: 'direct', media: ['text'], keyStorage: 'moonshot_api_key', baseUrl: 'https://api.moonshot.ai/v1', protocol: 'openai-compatible', status: 'integrated', aliases: ['kimi'] },
  { id: 'zai', label: 'GLM (Z.ai)', kind: 'direct', media: ['text'], keyStorage: 'zai_api_key', baseUrl: 'https://api.z.ai/api/paas/v4', protocol: 'openai-compatible', status: 'integrated', aliases: ['glm', 'zhipu'] },
  { id: 'dashscope', label: 'Qwen (Alibaba DashScope)', kind: 'direct', media: ['text'], keyStorage: 'dashscope_api_key', baseUrl: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', protocol: 'openai-compatible', status: 'integrated', aliases: ['qwen cloud', 'alibaba'] },
  { id: 'mistral', label: 'Mistral', kind: 'direct', media: ['text'], keyStorage: 'mistral_api_key', baseUrl: 'https://api.mistral.ai/v1', protocol: 'openai-compatible', status: 'integrated' },
  { id: 'minimax-api', label: 'MiniMax (text API)', kind: 'direct', media: ['text'], keyStorage: 'minimax_api_key', baseUrl: 'https://api.minimax.io/v1', protocol: 'openai-compatible', status: 'integrated', notes: 'Its own key. MiniMax voice still runs through Replicate.' },
  { id: 'meta-llama', label: 'Llama (Meta)', kind: 'direct', media: ['text'], status: 'planned', aliases: ['llama'], notes: 'No direct key. Reach Llama through OpenRouter, or run it locally with Ollama.' },
  { id: 'sakana', label: 'Sakana AI', kind: 'direct', media: ['text'], status: 'planned', notes: 'No public API confirmed. Add it as a custom endpoint if you have access.' },
  { id: 'xiaomi', label: 'Xiaomi MiMo', kind: 'direct', media: ['text'], status: 'planned', notes: 'API host not confirmed. Add it as a custom endpoint if you have access, or use it through OpenRouter.' },
  { id: 'amazon', label: 'Amazon (Bedrock, Nova)', kind: 'direct', media: ['text'], status: 'planned', notes: 'Bedrock needs AWS request signing, which is not built. Use it through OpenRouter, or through an OpenAI-compatible gateway as a custom endpoint.' },
  { id: 'tencent', label: 'Tencent Hunyuan', kind: 'direct', media: ['text'], status: 'planned', notes: 'Add it as a custom endpoint (it offers an OpenAI-compatible API), or use it through OpenRouter.' },
  { id: 'bytedance-ark', label: 'ByteDance (Volcano Ark, Doubao)', kind: 'direct', media: ['text'], status: 'planned', notes: 'Add it as a custom endpoint (OpenAI-compatible), or use Seedance and Seedream through fal.' },
  { id: 'ling', label: 'Ling (Ant Group)', kind: 'direct', media: ['text'], status: 'planned', notes: 'Use it through OpenRouter or a custom endpoint if a host offers it.' },
  { id: 'recraft', label: 'Recraft', kind: 'direct', media: ['image'], status: 'planned', notes: 'Not wired. Usually offered through fal or Replicate (not checked); say which route you want before it is built.' },
  { id: 'luma', label: 'Luma', kind: 'direct', media: ['video', 'image'], status: 'planned', notes: 'Not wired. Usually offered through fal or Replicate (not checked).' },
  { id: 'skyreels', label: 'SkyReels', kind: 'direct', media: ['video'], status: 'planned', notes: 'Not wired. Usually offered through fal (not checked).' },
  { id: 'decart', label: 'Decart', kind: 'direct', media: ['video'], status: 'planned', notes: 'Not wired. Route not checked.' },
  { id: 'topaz', label: 'Topaz Labs', kind: 'direct', media: ['image', 'video'], status: 'planned', notes: 'Not wired. Upscaling models are usually offered through fal or Replicate (not checked).' },
  { id: 'bria', label: 'Bria AI', kind: 'direct', media: ['image'], status: 'planned', notes: 'Not wired. Usually offered through fal or Replicate (not checked).' },
  { id: 'veed', label: 'VEED', kind: 'direct', media: ['video'], status: 'planned', notes: 'Not wired. Usually offered through fal (not checked).' },
  { id: 'heygen', label: 'HeyGen', kind: 'direct', media: ['video'], status: 'planned', notes: 'Not wired. HeyGen has its own API and key; avatar video is built on other routes today.' },
  { id: 'mirelo', label: 'Mirelo AI', kind: 'aggregator', media: ['sound'], keyStorage: 'fal_api_key', status: 'integrated', notes: 'Mirelo SFX 2.0 (sound effects that follow a video) runs through fal, so it uses the fal key: Sound page, Generate, SFX. Built from the documented API; not run against fal yet.' },
  { id: 'magi', label: 'MAGI (Sand AI)', kind: 'direct', media: ['video'], status: 'planned', notes: 'Not wired. Route not checked.' },
  { id: 'deepgram', label: 'Deepgram', kind: 'direct', media: ['transcription'], keyStorage: 'deepgram_api_key', baseUrl: 'https://api.deepgram.com/v1', status: 'integrated', notes: 'Speech-to-text (Nova-3) with word times and speakers, for subtitles and captions. Choose it under Subtitle transcription. Built from the documented API; not run with a real key yet.' },
  { id: 'midjourney', label: 'Midjourney (browser agent)', kind: 'agent', media: ['image'], status: 'integrated', notes: 'Your own Midjourney account, driven by a background browser agent; no API key.' },
];

let extraProviders: ModelProviderRecord[] = [];

/** Providers added at run time (custom endpoints, plan 49 phase 3). */
export const setExtraProviders = (providers: readonly ModelProviderRecord[]): void => {
  const builtin = new Set(BUILTIN_PROVIDERS.map((provider) => provider.id));
  extraProviders = providers.filter((provider) => !builtin.has(provider.id));
};

export const listModelProviders = (): readonly ModelProviderRecord[] => [...BUILTIN_PROVIDERS, ...extraProviders];

const normalizeKey = (raw: string): string => raw.trim().toLowerCase();

/** Maps any spelling used by a record or a saved setting to a provider id. */
export const normalizeProviderId = (raw: string | undefined | null): string => {
  const value = normalizeKey(raw || '');
  if (!value) return '';
  const providers = listModelProviders();
  const byId = providers.find((provider) => provider.id === value);
  if (byId) return byId.id;
  for (const provider of providers) {
    if (normalizeKey(provider.label) === value || provider.aliases?.some((alias) => normalizeKey(alias) === value)) return provider.id;
  }
  return value;
};

export const getModelProvider = (raw: string | undefined | null): ModelProviderRecord | undefined => {
  const id = normalizeProviderId(raw);
  return listModelProviders().find((provider) => provider.id === id);
};

/** Routes a model can be reached by. Records without an explicit list have one route: their own provider. */
export const getModelRoutes = (record: ModelCapabilityRecord): readonly ModelRoute[] => {
  if (record.routes?.length) return record.routes;
  const modelId = record.aliases.settings?.[0] || Object.values(record.aliases).find((ids) => ids?.length)?.[0] || record.key;
  return [{ providerId: normalizeProviderId(record.availability.providerSetting || record.provider), modelId }];
};

type KeyReader = (storageKey: string) => string | null | undefined;

const defaultKeyReader: KeyReader = (storageKey) => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage.getItem(storageKey);
  } catch {
    return null;
  }
};

/** Provider ids that have a saved key, or need none. Local and agent providers are reported by their own setup checks. */
export const getProvidersWithSavedKey = (read: KeyReader = defaultKeyReader): Set<string> => {
  const found = new Set<string>();
  for (const provider of listModelProviders()) {
    if (provider.keyOptional || (provider.keyStorage && (read(provider.keyStorage) || '').trim())) found.add(provider.id);
  }
  return found;
};

export type ProviderGroup = { provider: ModelProviderRecord | undefined; providerId: string; records: ModelCapabilityRecord[] };

/** Groups registry records by provider, for the Models page. Unknown providers keep their raw id. */
export const groupRecordsByProvider = (records: readonly ModelCapabilityRecord[]): ProviderGroup[] => {
  const groups = new Map<string, ProviderGroup>();
  for (const record of records) {
    const providerId = normalizeProviderId(record.provider) || 'unknown';
    const group = groups.get(providerId) || { provider: getModelProvider(providerId), providerId, records: [] };
    group.records.push(record);
    groups.set(providerId, group);
  }
  return [...groups.values()].sort((a, b) => (a.provider?.label || a.providerId).localeCompare(b.provider?.label || b.providerId));
};
