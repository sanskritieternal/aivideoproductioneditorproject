import { MODEL_CAPABILITY_RECORDS, findModelCapability, resolveModelAvailability, type ModelTask } from './modelCapabilityRegistry.ts';
import { isCustomVideoAdapterReady } from './customVideoAdapter.ts';

export type PreferredProviderId = 'custom' | 'gemini' | 'fal' | 'replicate' | 'xai' | 'local';
export type PreferredWorkflow = 'text' | 'image' | 'imageEdit' | 'video' | 'voice' | 'music' | 'transcription' | 'world' | 'object3d';

export type AppWideProviderPreference = {
  version: 1;
  provider: PreferredProviderId;
  applyToNewProjects: boolean;
  /** True means the existing per-workflow choice wins. */
  workflowOverrides: Partial<Record<PreferredWorkflow, boolean>>;
};

export type PreferredProviderResolution = {
  workflow: PreferredWorkflow;
  task: ModelTask;
  provider: string;
  modelId: string;
  source: 'job' | 'project' | 'workflow-override' | 'preferred-provider' | 'fallback';
  preferredProvider: PreferredProviderId;
  preferredStatus: 'custom' | 'supported' | 'unsupported' | 'unconfigured' | 'unavailable' | 'provider-blocked' | 'overridden';
  explanation: string;
};

export const APP_WIDE_PROVIDER_PREFERENCE_KEY = 'app_wide_provider_preference_v1';

export const PREFERRED_WORKFLOWS: readonly { id: PreferredWorkflow; label: string; task: ModelTask }[] = [
  { id: 'text', label: 'Text and planning', task: 'text-generation' },
  { id: 'image', label: 'Images', task: 'text-to-image' },
  { id: 'imageEdit', label: 'Image edits', task: 'image-edit' },
  { id: 'video', label: 'Video', task: 'text-to-video' },
  { id: 'voice', label: 'Voice', task: 'voice-synthesis' },
  { id: 'music', label: 'Music', task: 'music-generation' },
  { id: 'transcription', label: 'Transcription', task: 'speech-to-text' },
  { id: 'world', label: '3D worlds', task: 'world-generation' },
  { id: 'object3d', label: '3D objects', task: 'object-generation' },
];

const defaults: AppWideProviderPreference = { version: 1, provider: 'custom', applyToNewProjects: true, workflowOverrides: {} };
const providerChoices = new Set<PreferredProviderId>(['custom', 'gemini', 'fal', 'replicate', 'xai', 'local']);

export const getAppWideProviderPreference = (): AppWideProviderPreference => {
  if (typeof window === 'undefined') return { ...defaults, workflowOverrides: {} };
  try {
    const value = JSON.parse(window.localStorage.getItem(APP_WIDE_PROVIDER_PREFERENCE_KEY) || '{}') as Partial<AppWideProviderPreference>;
    return {
      version: 1,
      provider: providerChoices.has(value.provider as PreferredProviderId) ? value.provider! : 'custom',
      applyToNewProjects: value.applyToNewProjects !== false,
      workflowOverrides: Object.fromEntries(PREFERRED_WORKFLOWS.map(({ id }) => [id, value.workflowOverrides?.[id] === true])),
    };
  } catch {
    return { ...defaults, workflowOverrides: {} };
  }
};

export const setAppWideProviderPreference = (value: AppWideProviderPreference): void => {
  if (typeof window === 'undefined') return;
  const safe: AppWideProviderPreference = {
    version: 1,
    provider: providerChoices.has(value.provider) ? value.provider : 'custom',
    applyToNewProjects: value.applyToNewProjects !== false,
    workflowOverrides: Object.fromEntries(PREFERRED_WORKFLOWS.map(({ id }) => [id, value.workflowOverrides[id] === true])),
  };
  window.localStorage.setItem(APP_WIDE_PROVIDER_PREFERENCE_KEY, JSON.stringify(safe));
};

const matchesProvider = (recordProvider: string, preferred: PreferredProviderId): boolean => {
  const normalized = recordProvider.toLowerCase();
  if (preferred === 'gemini') return normalized === 'gemini' || normalized === 'google';
  return normalized === preferred;
};

export const resolveAppWideProvider = ({
  workflow,
  fallbackProvider,
  fallbackModelId,
  configuredProviders = new Set<string>(),
  blockedProviders = new Set<string>(),
  explicitModelId,
  projectModelId,
  preference = getAppWideProviderPreference(),
}: {
  workflow: PreferredWorkflow;
  fallbackProvider: string;
  fallbackModelId: string;
  configuredProviders?: ReadonlySet<string>;
  blockedProviders?: ReadonlySet<string>;
  explicitModelId?: string;
  projectModelId?: string;
  preference?: AppWideProviderPreference;
}): PreferredProviderResolution => {
  const task = PREFERRED_WORKFLOWS.find((item) => item.id === workflow)!.task;
  const base = { workflow, task, preferredProvider: preference.provider };
  if (explicitModelId) return { ...base, provider: findModelCapability(explicitModelId)?.provider || fallbackProvider, modelId: explicitModelId, source: 'job', preferredStatus: 'overridden', explanation: 'Explicit job model takes priority.' };
  if (projectModelId) return { ...base, provider: findModelCapability(projectModelId)?.provider || fallbackProvider, modelId: projectModelId, source: 'project', preferredStatus: 'overridden', explanation: 'Saved project model takes priority.' };
  if (preference.provider === 'custom') return { ...base, provider: fallbackProvider, modelId: fallbackModelId, source: 'workflow-override', preferredStatus: 'custom', explanation: 'Custom per workflow is selected.' };
  if (!preference.applyToNewProjects) return { ...base, provider: fallbackProvider, modelId: fallbackModelId, source: 'workflow-override', preferredStatus: 'overridden', explanation: 'Apply to new projects is off; the workflow choice remains unchanged.' };
  if (preference.workflowOverrides[workflow]) return { ...base, provider: fallbackProvider, modelId: fallbackModelId, source: 'workflow-override', preferredStatus: 'overridden', explanation: 'This workflow keeps its own override.' };
  if (blockedProviders.has(preference.provider)) return { ...base, provider: fallbackProvider, modelId: fallbackModelId, source: 'fallback', preferredStatus: 'provider-blocked', explanation: `${preference.provider} is blocked for this account or project; the visible workflow fallback is used.` };
  const candidates = MODEL_CAPABILITY_RECORDS.filter((record) =>
    (matchesProvider(record.provider, preference.provider) || matchesProvider(record.availability.providerSetting || '', preference.provider))
    && record.tasks.includes(task));
  if (!candidates.length) return { ...base, provider: fallbackProvider, modelId: fallbackModelId, source: 'fallback', preferredStatus: 'unsupported', explanation: `${preference.provider} does not have a verified Studio route for this task; the visible workflow fallback is used.` };
  const candidate = candidates.find((record) => resolveModelAvailability(record, configuredProviders) === 'ready');
  if (!candidate) return { ...base, provider: fallbackProvider, modelId: fallbackModelId, source: 'fallback', preferredStatus: candidates.some((record) => resolveModelAvailability(record, configuredProviders) === 'unavailable') ? 'unavailable' : 'unconfigured', explanation: `${preference.provider} supports this task but is not configured; the visible workflow fallback is used.` };
  const modelId = candidate.aliases.settings?.[0] || candidate.aliases['image-workspace']?.[0] || candidate.aliases['video-workspace']?.[0] || candidate.key;
  return { ...base, provider: preference.provider, modelId, source: 'preferred-provider', preferredStatus: 'supported', explanation: `${preference.provider} is configured and supports this task.` };
};

export const getConfiguredProviderIds = (): ReadonlySet<string> => {
  if (typeof window === 'undefined') return new Set();
  const has = (key: string) => Boolean(window.localStorage.getItem(key)?.trim());
  return new Set([
    has('gemini_api_key') && 'gemini',
    has('fal_api_key') && 'fal',
    has('replicate_api_key') && 'replicate',
    has('xai_api_key') && 'xai',
    has('elevenlabs_api_key') && 'elevenlabs',
    has('sarvam_api_key') && 'sarvam',
    has('sonauto_api_key') && 'sonauto',
    has('local_llm_config_v1') && 'local',
    // Without this, an install with only VEO Studio connected (and no Gemini/FAL/Replicate/xAI
    // key at all) never counts as "configured" for this system, so every workflow falls back
    // to resolveAppWideProvider's hardcoded 'gemini' fallback model regardless — the first
    // image/video generation a new user tries fails outright (see docs/qa #11).
    isCustomVideoAdapterReady() && 'custom',
  ].filter(Boolean) as string[]);
};

