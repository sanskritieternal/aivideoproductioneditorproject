/**
 * Custom model endpoints (plan 49, APP-280, phase 3): a model API the user adds
 * in the app, with its own base URL, key and model ids. Several can exist, each
 * with its own key. They join the shared registry as providers and text models,
 * so they appear on the Models page and in every text picker like built-in ones.
 *
 * An endpoint is for text, images, video or voice, and speaks either the
 * OpenAI-compatible format or a custom JSON one (APP-398, see endpointMapping.ts).
 * Entries saved before that carry neither field: they are OpenAI-compatible text
 * endpoints. Keys stay in this browser profile, in their own slot, never in a
 * project file.
 */
import { MODEL_CAPABILITY_RECORDS, type ModelCapabilityRecord, type ModelEntryPoint, type ModelMediaKind, type ModelTask } from './modelCapabilityRegistry.ts';
import { listModelProviders, setExtraProviders, type ModelProviderRecord } from './modelProviderRegistry.ts';
import { buildHostedTextRecord, hostedTextAlias } from './hostedTextModels.ts';
import { ENDPOINT_MEDIA, mappingProblem, sanitizeMapping, type EndpointFormat, type EndpointMapping, type EndpointMedia } from './endpointMapping.ts';
import { cleanVeoOptions, isVeoStudioOnline, veoStudioModels, veoStudioOptionsProblem, type VeoStudioOptions } from './veoStudioOnline.ts';

export const CUSTOM_ENDPOINTS_STORAGE_KEY = 'custom_endpoints_v1';
export const CUSTOM_ENDPOINT_PREFIX = 'ep-';

export type CustomEndpointModel = { id: string; label: string };
export type CustomEndpoint = {
  /** `ep-<slug>`: also the provider id. */
  id: string;
  label: string;
  /** API root with the version path, no trailing slash, for example https://api.example.com/v1 */
  baseUrl: string;
  models: CustomEndpointModel[];
  /** The model a picker starts with, when the user chose one. Left out to use the first model of the list. */
  defaultModelId?: string;
  /** Left out for text. */
  media?: EndpointMedia;
  /** Left out for OpenAI-compatible. */
  format?: EndpointFormat;
  /** Custom JSON only. */
  mapping?: EndpointMapping;
  /** Voice endpoints: the voice name sent when the caller picks none. */
  voice?: string;
  /** VEO Studio's online API only: the options sent with each request (see veoStudioOnline.ts). */
  veo?: VeoStudioOptions;
};

export const endpointMedia = (endpoint: Pick<CustomEndpoint, 'media'>): EndpointMedia => endpoint.media || 'text';
export const endpointFormat = (endpoint: Pick<CustomEndpoint, 'format'>): EndpointFormat => endpoint.format || 'openai';
/** The models a picker offers: the saved ones, except for a service the editor knows (see veoStudioOnline.ts). */
export const endpointModels = (endpoint: CustomEndpoint): CustomEndpointModel[] => (isVeoStudioOnline(endpoint) ? veoStudioModels(endpointMedia(endpoint), endpoint.models) : endpoint.models);

const endpointExtras = (media: EndpointMedia, format: EndpointFormat, mapping: unknown, voice: unknown, veo: unknown, baseUrl: string) => {
  // Only a VEO Studio endpoint keeps options; an empty set is stored as none.
  const options = media !== 'text' && format === 'openai' && isVeoStudioOnline({ baseUrl, format }) ? cleanVeoOptions(veo) : {};
  return {
    ...(media !== 'text' ? { media } : {}),
    ...(format === 'json' ? { format, mapping: sanitizeMapping(mapping, media) } : {}),
    ...(media === 'audio' && typeof voice === 'string' && voice.trim() ? { voice: voice.trim() } : {}),
    ...(Object.keys(options).length ? { veo: options } : {}),
  };
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const defaultStorage = (): StorageLike | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
};

export const PROVIDER_MODELS_STORAGE_KEY = 'provider_extra_models_v1';

export const customEndpointKeyStorage = (endpointId: string) => `custom_endpoint_key_${endpointId}`;

export const slugifyEndpointLabel = (label: string): string =>
  `${CUSTOM_ENDPOINT_PREFIX}${label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'endpoint'}`;

/** localhost, loopback and private (LAN) addresses: reached by the desktop's local bridge, plain http allowed. */
export const isLocalHostName = (host: string): boolean => {
  const value = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (value === 'localhost' || value.endsWith('.localhost') || value.endsWith('.local') || value === '::1') return true;
  const parts = value.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b] = parts;
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
};

export type EndpointValidation =
  | { ok: true; baseUrl: string; host: string; local: boolean }
  | { ok: false; error: string };

export const validateEndpointBaseUrl = (raw: string): EndpointValidation => {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, error: 'Enter the full API address, for example https://api.example.com/v1' };
  }
  if (url.username || url.password) return { ok: false, error: 'Do not put a user name or password in the address. Use the key field.' };
  if (url.search || url.hash) return { ok: false, error: 'The address must not have a ? or # part.' };
  const host = url.hostname;
  const local = isLocalHostName(host);
  if (local) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, error: 'Use http:// or https://.' };
  } else {
    if (url.protocol !== 'https:') return { ok: false, error: 'An address on the internet must start with https://.' };
    if (url.port) return { ok: false, error: 'Addresses with a port number are only allowed for local servers.' };
    if (/^[\d.]+$/.test(host) || host.includes(':')) return { ok: false, error: 'Use a host name, not an IP address.' };
  }
  const baseUrl = `${url.origin}${url.pathname}`.replace(/\/+$/, '');
  return { ok: true, baseUrl, host, local };
};

export const readEndpoints = (storage: StorageLike | null = defaultStorage()): CustomEndpoint[] => {
  try {
    const parsed = JSON.parse(storage?.getItem(CUSTOM_ENDPOINTS_STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: CustomEndpoint[] = [];
    for (const item of parsed) {
      if (!item || typeof item.id !== 'string' || !item.id.startsWith(CUSTOM_ENDPOINT_PREFIX) || seen.has(item.id)) continue;
      if (typeof item.label !== 'string' || typeof item.baseUrl !== 'string') continue;
      seen.add(item.id);
      const models = Array.isArray(item.models)
        ? item.models.filter((model: any) => model && typeof model.id === 'string' && model.id.trim()).map((model: any) => ({ id: String(model.id).trim(), label: String(model.label || model.id).trim() }))
        : [];
      const media: EndpointMedia = ENDPOINT_MEDIA.includes(item.media) ? item.media : 'text';
      const defaultModelId = typeof item.defaultModelId === 'string' && models.some((model) => model.id === item.defaultModelId) ? item.defaultModelId : undefined;
      result.push({ id: item.id, label: item.label, baseUrl: item.baseUrl, models, ...(defaultModelId ? { defaultModelId } : {}), ...endpointExtras(media, item.format === 'json' ? 'json' : 'openai', item.mapping, item.voice, item.veo, item.baseUrl) });
    }
    return result;
  } catch {
    return [];
  }
};

const writeEndpoints = (endpoints: readonly CustomEndpoint[], storage: StorageLike | null) => {
  try { storage?.setItem(CUSTOM_ENDPOINTS_STORAGE_KEY, JSON.stringify(endpoints)); } catch { /* storage blocked: kept for this session only */ }
};

const registryMedia = (media: EndpointMedia): ModelMediaKind => (media === 'audio' ? 'voice' : media);

export const buildEndpointProvider = (endpoint: CustomEndpoint): ModelProviderRecord => {
  const media = endpointMedia(endpoint);
  const checked = validateEndpointBaseUrl(endpoint.baseUrl);
  return {
    id: endpoint.id,
    label: endpoint.label,
    kind: 'custom',
    media: [registryMedia(media)],
    keyStorage: customEndpointKeyStorage(endpoint.id),
    // A server on this computer or network usually needs no key.
    keyOptional: checked.ok && checked.local,
    baseUrl: endpoint.baseUrl,
    ...(media === 'text' && endpointFormat(endpoint) === 'openai' ? { protocol: 'openai-compatible' as const } : {}),
    status: 'integrated',
    notes: 'Custom endpoint added in Settings > AI providers.',
  };
};

/** The pages, besides Settings, where models of each kind can be picked. */
const PAGE_ENTRIES: Record<Exclude<EndpointMedia, 'text'>, readonly ModelEntryPoint[]> = {
  image: ['image-workspace', 'project-hub', 'nodes'],
  video: ['video-workspace', 'project-hub', 'nodes'],
  audio: ['sound-workspace', 'project-hub', 'avatar-workspace'],
};

export const buildEndpointRecords = (endpoint: CustomEndpoint): ModelCapabilityRecord[] => {
  const media = endpointMedia(endpoint);
  const notes = `Custom endpoint ${endpoint.label}. Not run with a real key yet.`;
  const availability = { kind: 'custom-configuration' as const, providerSetting: endpoint.id };
  if (media === 'text') return endpointModels(endpoint).map((model) => buildHostedTextRecord(endpoint.id, { id: model.id, label: model.label }, { availability, notes }));
  const takesImage = media !== 'audio' && (isVeoStudioOnline(endpoint) || endpointFormat(endpoint) === 'openai' || Boolean(endpoint.mapping?.requestBody.includes('{{imageBase64}}')));
  const avatarOnly = endpointTakesAudio(endpoint);
  const tasks: ModelTask[] = avatarOnly ? ['image-to-video'] : media === 'audio' ? ['voice-synthesis']
    : media === 'image' ? ['text-to-image', ...(takesImage ? ['image-edit' as const] : [])]
      : ['text-to-video', ...(takesImage ? ['image-to-video' as const] : [])];
  return endpointModels(endpoint).map((model) => {
    const alias = hostedTextAlias(endpoint.id, model.id);
    const entries: readonly ModelEntryPoint[] = avatarOnly ? (['avatar-workspace'] as const) : PAGE_ENTRIES[media];
    // Like the built-in image and video models (APP-464). Nothing routes to an endpoint model by itself: the automatic choice works from a fixed list of built-in ids, so this lists the model and changes no behaviour.
    const listed: readonly ModelEntryPoint[] = media === 'audio' || avatarOnly ? entries : [...entries, 'assistant', 'auto-routing'];
    return {
      key: `${endpoint.id}:${media}:${model.id}`,
      label: model.label,
      provider: endpoint.id,
      media: registryMedia(media),
      tasks,
      inputs: avatarOnly ? { prompt: true, image: 'required' as const, audio: 'required' as const } : { prompt: true, ...(takesImage ? { image: 'optional' as const } : {}) },
      status: 'integrated',
      verification: 'not-verified',
      availability,
      entryPoints: ['settings', ...listed],
      aliases: { settings: [alias], ...Object.fromEntries(listed.map((entry) => [entry, [alias]])) },
      notes,
    };
  });
};

/** A video endpoint whose request has a place for a voice track ({{audioBase64}}): an avatar model, offered on the Avatar page only. */
export const endpointTakesAudio = (endpoint: Pick<CustomEndpoint, 'media' | 'format' | 'mapping'>): boolean =>
  endpointMedia(endpoint) === 'video' && endpointFormat(endpoint) === 'json' && Boolean(endpoint.mapping?.requestBody.includes('{{audioBase64}}'));

export type EndpointChoice = { id: string; label: string; modelId: string; modelLabel: string; endpoint: CustomEndpoint };

const choicesOf = (endpoints: CustomEndpoint[]): EndpointChoice[] => endpoints.flatMap((endpoint) => endpointModels(endpoint).map((model) => ({
  id: hostedTextAlias(endpoint.id, model.id),
  label: `${model.label} (${endpoint.label})`,
  modelId: model.id,
  modelLabel: model.label,
  endpoint,
})));

/** Every model of every saved endpoint of one kind. `id` is what a picker stores. Video endpoints that need a voice track are left out: only the Avatar page has one. */
export const listEndpointChoices = (media: EndpointMedia, storage: StorageLike | null = defaultStorage()): EndpointChoice[] =>
  choicesOf(readEndpoints(storage).filter((endpoint) => endpointMedia(endpoint) === media && !endpointTakesAudio(endpoint)));

/**
 * The model id a page should start with for endpoints of this kind: the first saved endpoint's own default
 * model (the "Default model" picked in Settings), or, when none of them has one, the first model of the
 * first endpoint, as before (APP-972).
 */
export const defaultEndpointChoiceId = (media: EndpointMedia, storage: StorageLike | null = defaultStorage()): string | undefined => {
  const endpoints = readEndpoints(storage).filter((endpoint) => endpointMedia(endpoint) === media && !endpointTakesAudio(endpoint));
  for (const endpoint of endpoints) {
    if (!endpoint.defaultModelId) continue;
    const model = endpointModels(endpoint).find((item) => item.id === endpoint.defaultModelId);
    if (model) return hostedTextAlias(endpoint.id, model.id);
  }
  return choicesOf(endpoints)[0]?.id;
};

/** The video endpoints that take a voice track: the avatar models of the user's own endpoints. */
export const listAvatarEndpointChoices = (storage: StorageLike | null = defaultStorage()): EndpointChoice[] =>
  choicesOf(readEndpoints(storage).filter(endpointTakesAudio));

export const findEndpointChoice = (id: string | undefined | null, media: EndpointMedia, storage: StorageLike | null = defaultStorage()): EndpointChoice | undefined =>
  id && id.startsWith(CUSTOM_ENDPOINT_PREFIX) ? [...listEndpointChoices(media, storage), ...(media === 'video' ? listAvatarEndpointChoices(storage) : [])].find((choice) => choice.id === id) : undefined;

export const isEndpointModelId = (id: string | undefined | null, media: EndpointMedia, storage: StorageLike | null = defaultStorage()): boolean =>
  Boolean(findEndpointChoice(id, media, storage));

/** True when the endpoint behind a model is on this computer or network (nothing is billed by an outside service). */
export const isLocalEndpointModel = (id: string, media: EndpointMedia, storage: StorageLike | null = defaultStorage()): boolean => {
  const choice = findEndpointChoice(id, media, storage);
  const checked = choice && validateEndpointBaseUrl(choice.endpoint.baseUrl);
  return Boolean(checked && checked.ok && checked.local);
};

export const readEndpointKey = (endpointId: string, storage: StorageLike | null = defaultStorage()): string =>
  (storage?.getItem(customEndpointKeyStorage(endpointId)) || '').trim();

/**
 * The "API" line of a page's readiness list. A model of an added endpoint needs that endpoint's own key (none for a
 * server on this computer or network); every other model goes by the keys the app already knows about.
 */
export const apiReadiness = (modelId: string, media: EndpointMedia, appKeysReady: boolean, storage: StorageLike | null = defaultStorage()): { ready: boolean; detail: string } => {
  const choice = findEndpointChoice(modelId, media, storage);
  if (!choice) return { ready: appKeysReady, detail: appKeysReady ? 'Keys connected' : 'Connect API keys' };
  if (readEndpointKey(choice.endpoint.id, storage)) return { ready: true, detail: 'Endpoint key saved' };
  if (isLocalEndpointModel(modelId, media, storage)) return { ready: true, detail: 'Local server, no key needed' };
  return { ready: false, detail: 'Add the key of this endpoint' };
};

const registryListeners = new Set<() => void>();
export const subscribeCustomEndpoints = (listener: () => void): (() => void) => {
  registryListeners.add(listener);
  return () => { registryListeners.delete(listener); };
};

/** Text models the user added to a built-in hosted provider (for example from its "Fetch models" list), by provider id. */
export const readProviderModels = (storage: StorageLike | null = defaultStorage()): Record<string, CustomEndpointModel[]> => {
  try {
    const parsed = JSON.parse(storage?.getItem(PROVIDER_MODELS_STORAGE_KEY) || '{}');
    const result: Record<string, CustomEndpointModel[]> = {};
    for (const [providerId, list] of Object.entries(parsed && typeof parsed === 'object' ? parsed : {})) {
      if (!Array.isArray(list)) continue;
      const models = list.filter((model: any) => model && typeof model.id === 'string' && model.id.trim()).map((model: any) => ({ id: String(model.id).trim(), label: String(model.label || model.id).trim() }));
      if (models.length) result[providerId] = models;
    }
    return result;
  } catch {
    return {};
  }
};

export const saveProviderModels = (providerId: string, models: readonly CustomEndpointModel[], storage: StorageLike | null = defaultStorage()): void => {
  const all = readProviderModels(storage);
  const merged = [...new Map([...(all[providerId] || []), ...models].map((model) => [model.id, { id: model.id, label: model.label || model.id }] as const)).values()];
  all[providerId] = merged;
  try { storage?.setItem(PROVIDER_MODELS_STORAGE_KEY, JSON.stringify(all)); } catch { /* blocked */ }
  registerCustomEndpoints(storage);
};

export const removeProviderModel = (providerId: string, modelId: string, storage: StorageLike | null = defaultStorage()): void => {
  const all = readProviderModels(storage);
  all[providerId] = (all[providerId] || []).filter((model) => model.id !== modelId);
  if (!all[providerId].length) delete all[providerId];
  try { storage?.setItem(PROVIDER_MODELS_STORAGE_KEY, JSON.stringify(all)); } catch { /* blocked */ }
  registerCustomEndpoints(storage);
};

let addedProviderModelKeys = new Set<string>();

/** Puts the saved endpoints and added models into the shared registry. Replaces what an earlier call added. */
export const registerCustomEndpoints = (storage: StorageLike | null = defaultStorage()): CustomEndpoint[] => {
  const endpoints = readEndpoints(storage);
  setExtraProviders(endpoints.map(buildEndpointProvider));
  const records = MODEL_CAPABILITY_RECORDS as ModelCapabilityRecord[];
  for (let index = records.length - 1; index >= 0; index -= 1) {
    if (records[index].key.startsWith(CUSTOM_ENDPOINT_PREFIX) || addedProviderModelKeys.has(records[index].key)) records.splice(index, 1);
  }
  addedProviderModelKeys = new Set();
  for (const endpoint of endpoints) records.push(...buildEndpointRecords(endpoint));
  const known = new Set(records.map((record) => record.key));
  for (const [providerId, models] of Object.entries(readProviderModels(storage))) {
    if (providerId.startsWith(CUSTOM_ENDPOINT_PREFIX) || !listModelProviders().some((provider) => provider.id === providerId && provider.protocol)) continue;
    for (const model of models) {
      const record = buildHostedTextRecord(providerId, model, { notes: 'Added by you from the model list of the provider. Not run with a real key yet.' });
      if (known.has(record.key)) continue;
      known.add(record.key);
      addedProviderModelKeys.add(record.key);
      records.push(record);
    }
  }
  registryListeners.forEach((listener) => listener());
  return endpoints;
};

export type SaveEndpointInput = {
  id?: string; label: string; baseUrl: string; models: readonly CustomEndpointModel[]; apiKey?: string;
  /** The model a picker should start with. Dropped when it is not one of `models`. */
  defaultModelId?: string;
  /** Left out when updating keeps what is saved. */
  media?: EndpointMedia; format?: EndpointFormat; mapping?: EndpointMapping; voice?: string;
  /** VEO Studio's online API: the options kept with the endpoint. */
  veo?: VeoStudioOptions;
  /** Forget the saved key. */
  removeKey?: boolean;
};
export type SaveEndpointResult = { ok: true; endpoint: CustomEndpoint; host: string; local: boolean; keyDropped?: boolean } | { ok: false; error: string };

const originOf = (url: string): string => { try { return new URL(url).origin; } catch { return url; } };

/** Adds or updates an endpoint. A blank `apiKey` keeps the saved one; the caller must still get the host approved on the desktop. */
export const saveEndpoint = (input: SaveEndpointInput, storage: StorageLike | null = defaultStorage()): SaveEndpointResult => {
  const label = input.label.trim();
  if (!label || label.length > 40) return { ok: false, error: 'Give the endpoint a name of 1 to 40 characters.' };
  const checked = validateEndpointBaseUrl(input.baseUrl);
  if (checked.ok === false) return { ok: false, error: checked.error };
  const models = [...new Map(input.models.map((model) => [model.id.trim(), { id: model.id.trim(), label: (model.label || model.id).trim() }] as const).filter(([id]) => id)).values()];
  const existing = readEndpoints(storage);
  let id = input.id;
  if (!id) {
    const base = slugifyEndpointLabel(label);
    id = base;
    for (let n = 2; existing.some((item) => item.id === id); n += 1) id = `${base}-${n}`;
  }
  const before = existing.find((item) => item.id === id);
  const media = input.media ?? (before ? endpointMedia(before) : 'text');
  const format = input.format ?? (before ? endpointFormat(before) : 'openai');
  const extras = endpointExtras(media, format, input.mapping ?? before?.mapping, input.voice ?? before?.voice, input.veo ?? before?.veo, checked.baseUrl);
  if (extras.mapping) {
    const problem = mappingProblem(extras.mapping, media);
    if (problem) return { ok: false, error: problem };
  }
  if (extras.veo) {
    const problem = veoStudioOptionsProblem(extras.veo);
    if (problem) return { ok: false, error: problem };
  }
  const defaultModelId = input.defaultModelId && models.some((model) => model.id === input.defaultModelId) ? input.defaultModelId : undefined;
  const endpoint: CustomEndpoint = { id, label, baseUrl: checked.baseUrl, models, ...(defaultModelId ? { defaultModelId } : {}), ...extras };
  // A saved key belongs to the server it was typed for: moving the endpoint to another one forgets it.
  const moved = Boolean(before) && originOf(before!.baseUrl) !== originOf(checked.baseUrl);
  const keyDropped = moved && !input.apiKey?.trim() && Boolean(storage?.getItem(customEndpointKeyStorage(id)));
  if (keyDropped || input.removeKey) { try { storage?.removeItem(customEndpointKeyStorage(id)); } catch { /* blocked */ } }
  const next = existing.some((item) => item.id === id) ? existing.map((item) => (item.id === id ? endpoint : item)) : [...existing, endpoint];
  writeEndpoints(next, storage);
  if (input.apiKey?.trim()) { try { storage?.setItem(customEndpointKeyStorage(id), input.apiKey.trim()); } catch { /* blocked */ } }
  registerCustomEndpoints(storage);
  return { ok: true, endpoint, host: checked.host, local: checked.local, ...(keyDropped ? { keyDropped } : {}) };
};

export const deleteEndpoint = (id: string, storage: StorageLike | null = defaultStorage()): void => {
  writeEndpoints(readEndpoints(storage).filter((item) => item.id !== id), storage);
  try { storage?.removeItem(customEndpointKeyStorage(id)); } catch { /* blocked */ }
  registerCustomEndpoints(storage);
};

export type TextTarget = {
  providerId: string; label: string; baseUrl: string; apiKey: string; local: boolean;
  /** Set for a custom JSON text endpoint, which is not called with the chat protocol. */
  json?: CustomEndpoint;
};

/** Where to send a text request for a provider: its API root and saved key. Undefined when it has no OpenAI-compatible API. */
export const resolveTextTarget = (providerId: string, storage: StorageLike | null = defaultStorage()): TextTarget | undefined => {
  const provider = listModelProviders().find((item) => item.id === providerId);
  const json = readEndpoints(storage).find((item) => item.id === providerId && endpointMedia(item) === 'text' && endpointFormat(item) === 'json');
  if (!provider || (provider.protocol !== 'openai-compatible' && !json) || !provider.baseUrl) return undefined;
  const apiKey = (provider.keyStorage && storage?.getItem(provider.keyStorage)) || '';
  const checked = validateEndpointBaseUrl(provider.baseUrl);
  return { providerId, label: provider.label, baseUrl: provider.baseUrl.replace(/\/+$/, ''), apiKey: apiKey.trim(), local: checked.ok ? checked.local : false, ...(json ? { json } : {}) };
};

/** Model ids from an OpenAI-style `GET /models` answer (`data[].id`), or a plain `models[]` list. */
export const parseModelList = (json: unknown): CustomEndpointModel[] => {
  const root = json as { data?: unknown; models?: unknown } | null;
  const list = Array.isArray(root?.data) ? root!.data : Array.isArray(root?.models) ? root!.models : Array.isArray(json) ? json : [];
  const seen = new Set<string>();
  const result: CustomEndpointModel[] = [];
  for (const item of list as unknown[]) {
    const id = typeof item === 'string' ? item : typeof (item as any)?.id === 'string' ? (item as any).id : typeof (item as any)?.name === 'string' ? (item as any).name : '';
    const clean = id.trim();
    if (clean && !seen.has(clean)) { seen.add(clean); result.push({ id: clean, label: clean }); }
  }
  return result;
};

export type EndpointProbe = { ok: true; models: CustomEndpointModel[] } | { ok: false; error: string };

/**
 * The request that asks an API for its model list. Anthropic's own list needs its key in `x-api-key` and an
 * `anthropic-version` header (without it the answer is "HTTP 400: anthropic-version: header is required"), and
 * returns 20 models a page unless asked for more. Every other host gets the OpenAI-style bearer header.
 */
export const modelListRequest = (target: Pick<TextTarget, 'baseUrl' | 'apiKey'>): { url: string; headers: Record<string, string> } => {
  let host = '';
  try { host = new URL(target.baseUrl).hostname.toLowerCase(); } catch { /* not a URL: treated as a generic host below */ }
  if (host === 'api.anthropic.com') {
    return {
      url: `${target.baseUrl}/models?limit=1000`,
      headers: { 'anthropic-version': '2023-06-01', ...(target.apiKey ? { 'x-api-key': target.apiKey } : {}) },
    };
  }
  return { url: `${target.baseUrl}/models`, headers: target.apiKey ? { Authorization: `Bearer ${target.apiKey}` } : {} };
};

/** Asks the API for its model list. The only call the Models page makes to a provider; it sends no prompt. */
export const fetchEndpointModels = async (
  target: Pick<TextTarget, 'baseUrl' | 'apiKey'>,
  fetchFn: typeof fetch = (input, init) => fetch(input, init),
): Promise<EndpointProbe> => {
  try {
    const request = modelListRequest(target);
    const response = await fetchFn(request.url, { headers: request.headers, credentials: 'omit' });
    const text = await response.text();
    if (!response.ok) {
      let message = '';
      try { const parsed = JSON.parse(text); message = parsed?.error?.message || parsed?.error || parsed?.message || ''; } catch { /* not JSON */ }
      return { ok: false, error: `HTTP ${response.status}${message ? `: ${typeof message === 'string' ? message : JSON.stringify(message)}` : ''}` };
    }
    let json: unknown = null;
    try { json = JSON.parse(text); } catch { return { ok: false, error: 'The address answered, but not with a model list. Check that it is the API root (for example ending in /v1).' }; }
    const models = parseModelList(json);
    return models.length ? { ok: true, models } : { ok: false, error: 'The address answered, but the model list was empty.' };
  } catch (error: any) {
    return { ok: false, error: String(error?.message || error) };
  }
};

export { hostedTextAlias };

/**
 * On the desktop, a host that is not on the built-in list must be approved by the user in a native
 * dialog before the editor will send requests (and a key) to it. In a plain browser there is no
 * such bridge and the browser's own rules apply. Resolves true when requests may go ahead.
 */
export const ensureEndpointHostAllowed = async (host: string, label: string): Promise<{ ok: boolean; error?: string }> => {
  const bridge = typeof window === 'undefined' ? undefined : window.electron?.networkProxy;
  if (!bridge?.approveHost) return { ok: true };
  const result = await bridge.approveHost({ host, label });
  return result.ok ? { ok: true } : { ok: false, error: result.error || 'Not allowed.' };
};
