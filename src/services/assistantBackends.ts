/**
 * Which AI answers in the Assistant: the provider list, the models offered under each, and the
 * choice a conversation starts with. Pure, so the picker's rules can be tested without the app.
 */
import { currentModelId } from '../data/modelLifecycle.ts';
import type { LocalAgentId, LocalAgentInfo } from './localAgentsService.ts';

export type AssistantProviderId = 'gemini' | 'local' | LocalAgentId;
/** `group`: 'local' runs on this computer (Claude Code, Codex, an Ollama / LM Studio model); 'cloud' is a hosted API. */
export type AssistantProviderOption = { id: AssistantProviderId; label: string; available: boolean; hint: string; group: 'local' | 'cloud' };
export const ASSISTANT_PROVIDER_GROUPS: Array<{ id: 'local' | 'cloud'; label: string }> = [
  { id: 'local', label: 'Local — on this computer' },
  { id: 'cloud', label: 'Cloud API' },
];
/** `id` is what is sent to the provider; an empty id means "let the provider decide". */
export type AssistantModelOption = { id: string; label: string };
export type AssistantBackendChoice = { provider: AssistantProviderId; model: string };
export type ReportedAgentModels = Partial<Record<LocalAgentId, Array<{ value: string; name: string }>>>;

const DEFAULT_MODEL: AssistantModelOption = { id: '', label: 'Default' };

/** The Gemini text models the Studio already uses. Default keeps picking by mode (Pro with tools, Flash otherwise). */
export const GEMINI_ASSISTANT_MODELS: AssistantModelOption[] = [
  { id: '', label: 'Default (by mode)' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
];

/**
 * Shown for an agent until it has reported the models its login offers. The ids are short names
 * the agent bridge matches against the real list; one the login lacks fails with the agent's own
 * list in the error.
 */
export const AGENT_FALLBACK_MODELS: Record<LocalAgentId, AssistantModelOption[]> = {
  'claude-code': [DEFAULT_MODEL, { id: 'opus', label: 'Opus' }, { id: 'sonnet', label: 'Sonnet' }, { id: 'haiku', label: 'Haiku' }],
  codex: [DEFAULT_MODEL],
  'gemini-cli': [DEFAULT_MODEL],
};

const isAgent = (id: string): id is LocalAgentId => id === 'claude-code' || id === 'codex' || id === 'gemini-cli';
export const isAssistantAgentProvider = isAgent;

export const listAssistantProviders = (input: {
  geminiReady: boolean;
  localReady: boolean;
  localModel?: string;
  agents: LocalAgentInfo[];
}): AssistantProviderOption[] => [
  // Local first: the agents signed in from the terminal, then a model served on this computer.
  ...input.agents.map((agent): AssistantProviderOption => {
    const available = agent.installed && agent.adapterAvailable;
    return { id: agent.id, label: agent.label, group: 'local', available, hint: available ? 'Runs on this computer with your own login for this agent.' : agent.loginHint || `${agent.label} is not installed on this computer.` };
  }),
  {
    id: 'local', label: 'Ollama / LM Studio', group: 'local', available: input.localReady,
    hint: input.localReady ? `Runs on this computer${input.localModel ? ` (${input.localModel})` : ''}.` : 'Choose a model in Local AI (Ollama, LM Studio or an OpenAI-compatible server).',
  },
  { id: 'gemini', label: 'Gemini', group: 'cloud', available: input.geminiReady, hint: input.geminiReady ? 'Uses your Gemini API key.' : 'Add a Gemini API key in Settings to use this.' },
];

export const listAssistantModels = (provider: AssistantProviderId, input: { localModel?: string; reported?: ReportedAgentModels } = {}): AssistantModelOption[] => {
  if (provider === 'gemini') return GEMINI_ASSISTANT_MODELS;
  if (provider === 'local') return [{ id: '', label: input.localModel ? `Default (${input.localModel})` : 'Default' }];
  const reported = input.reported?.[provider];
  if (reported?.length) return [DEFAULT_MODEL, ...reported.filter((model) => model.value !== 'default').map((model) => ({ id: model.value, label: model.name }))];
  return AGENT_FALLBACK_MODELS[provider] || [DEFAULT_MODEL];
};

/**
 * The backend a conversation uses. One the user picked for this conversation always wins. An
 * untouched conversation takes the last choice made anywhere, if that provider can still run,
 * and otherwise the first provider that can: Gemini, then a local model, then an agent
 * (signed-in ones first).
 */
export const resolveAssistantBackend = (
  thread: { provider?: string; providerChosen?: boolean; model?: string } | null | undefined,
  lastChoice: AssistantBackendChoice | null,
  providers: AssistantProviderOption[],
  agents: LocalAgentInfo[] = [],
): AssistantBackendChoice => {
  const known = (id: string | undefined): id is AssistantProviderId => providers.some((provider) => provider.id === id) || id === 'gemini' || id === 'local' || isAgent(id || '');
  // Conversations saved before the picker existed always carried "gemini"; only another value proves a choice.
  if (thread && known(thread.provider) && (thread.providerChosen || thread.provider !== 'gemini')) return { provider: thread.provider, model: currentModelId(thread.model || '') };
  const usable = (id: AssistantProviderId) => providers.some((provider) => provider.id === id && provider.available);
  if (lastChoice && usable(lastChoice.provider)) return { provider: lastChoice.provider, model: currentModelId(lastChoice.model || '') };
  if (usable('gemini')) return { provider: 'gemini', model: '' };
  if (usable('local')) return { provider: 'local', model: '' };
  const ready = agents.filter((agent) => usable(agent.id));
  const agent = ready.find((entry) => entry.login === 'signed-in') || ready.find((entry) => entry.login === 'likely') || ready[0];
  return { provider: agent?.id || 'gemini', model: '' };
};

// ---------------------------------------------------------------------------
// Small persisted state: the last choice, and the models each agent reported.

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export const ASSISTANT_LAST_BACKEND_KEY = 'assistant_last_backend_v1';
export const ASSISTANT_AGENT_MODELS_KEY = 'assistant_agent_models_v1';

const readJson = (storage: StorageLike | null | undefined, key: string): unknown => {
  try { return JSON.parse(storage?.getItem(key) || 'null'); } catch { return null; }
};

export const loadLastAssistantBackend = (storage: StorageLike | null | undefined): AssistantBackendChoice | null => {
  const value = readJson(storage, ASSISTANT_LAST_BACKEND_KEY) as Partial<AssistantBackendChoice> | null;
  if (!value || typeof value.provider !== 'string') return null;
  if (value.provider !== 'gemini' && value.provider !== 'local' && !isAgent(value.provider)) return null;
  return { provider: value.provider, model: typeof value.model === 'string' ? value.model : '' };
};

export const saveLastAssistantBackend = (storage: StorageLike | null | undefined, choice: AssistantBackendChoice) => {
  try { storage?.setItem(ASSISTANT_LAST_BACKEND_KEY, JSON.stringify(choice)); } catch { /* the choice still applies to this conversation */ }
};

export const loadReportedAgentModels = (storage: StorageLike | null | undefined): ReportedAgentModels => {
  const value = readJson(storage, ASSISTANT_AGENT_MODELS_KEY);
  const out: ReportedAgentModels = {};
  if (!value || typeof value !== 'object') return out;
  for (const [agent, models] of Object.entries(value as Record<string, unknown>)) {
    if (!isAgent(agent) || !Array.isArray(models)) continue;
    out[agent] = models.filter((model): model is { value: string; name: string } => Boolean(model) && typeof (model as any).value === 'string' && typeof (model as any).name === 'string').slice(0, 60);
  }
  return out;
};

export const saveReportedAgentModels = (storage: StorageLike | null | undefined, models: ReportedAgentModels) => {
  try { storage?.setItem(ASSISTANT_AGENT_MODELS_KEY, JSON.stringify(models)); } catch { /* the list is rebuilt the next time the agent starts */ }
};

/**
 * An agent's failure as the user should read it: without the IPC wrapper text, and with what to
 * do when the agent is simply not signed in.
 */
export const describeAgentError = (error: unknown, agent: { label: string; loginHint?: string } | null | undefined): string => {
  const raw = (error instanceof Error ? error.message : String(error || 'The agent failed.'))
    .replace(/^Error invoking remote method '[^']*':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .replace(/^Internal error:\s*/i, '')
    .trim();
  const label = agent?.label || 'The agent';
  if (/authentication required|not logged in|not signed in|unauthori[sz]ed|login required/i.test(raw)) {
    return `${label} is not signed in on this computer. ${agent?.loginHint || 'Sign in from a terminal, then send the message again.'}`.trim();
  }
  // The installed agent is older than the model asked for: its own message says how to update.
  if (/does not support this model/i.test(raw)) return `${raw} Until then, pick another model in the Model dropdown.`;
  return raw || `${label} failed.`;
};
