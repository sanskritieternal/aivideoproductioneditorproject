import type { GoogleGenAI } from '@google/genai';
import {
  buildChatCompletionRequest,
  generateContentWithLocalLlm,
  getLocalLlmConfig,
  isLocalLlmReady,
  isLocalServable,
  setLocalLlmConfig,
} from './localLlmService.ts';
import { resolveTextTarget, validateEndpointBaseUrl } from './customEndpoints.ts';
import { emitModelChoiceChanged } from './modelChoiceEvents.ts';

const LEGACY_KEY = 'pipeline_text_provider';
const SETTINGS_KEY = 'pipeline_text_provider_v2';

export type PipelineTextProviderId = 'gemini-api' | 'local-server' | 'codex-agent' | 'gemini-cli-agent' | 'claude-code-agent';
export type PipelineTextConnectionType = 'api-key' | 'local-server' | 'subscription-agent';
export type PipelineTextTask = 'plain-text' | 'structured-output' | 'script-writing' | 'script-analysis' | 'shot-planning' | 'concept-writing' | 'review-analysis';
/** `remoteProviderId` (local-server only): a hosted provider or saved endpoint from AI providers, Models. The request goes to its own address with its own key. */
export type PipelineTextSelection = { providerId: PipelineTextProviderId; modelId?: string; remoteProviderId?: string };
export type PipelineTextProjectOverride = { enabled: boolean; selection: PipelineTextSelection };

export type PipelineTextProviderCapability = {
  id: PipelineTextProviderId;
  label: string;
  connectionType: PipelineTextConnectionType;
  structuredOutput: true;
  streaming: boolean;
  cancellation: boolean;
  modelSource: 'provider-default' | 'local-configuration' | 'agent-login';
  billingNote: string;
  tasks: readonly PipelineTextTask[];
};

const PIPELINE_TASKS: readonly PipelineTextTask[] = ['plain-text', 'structured-output', 'script-writing', 'script-analysis', 'shot-planning', 'concept-writing', 'review-analysis'];

export const PIPELINE_TEXT_PROVIDERS: readonly PipelineTextProviderCapability[] = [
  {
    id: 'gemini-api', label: 'Gemini API', connectionType: 'api-key', structuredOutput: true,
    streaming: false, cancellation: false, modelSource: 'provider-default',
    billingNote: 'Uses the configured Gemini API key and its API billing.',
    tasks: PIPELINE_TASKS,
  },
  {
    id: 'local-server', label: 'Local / OpenAI-compatible', connectionType: 'local-server', structuredOutput: true,
    streaming: false, cancellation: false, modelSource: 'local-configuration',
    billingNote: 'Uses the configured local server; the Studio does not switch to a paid API.',
    tasks: PIPELINE_TASKS,
  },
  {
    id: 'codex-agent', label: 'Codex CLI', connectionType: 'subscription-agent', structuredOutput: true,
    streaming: false, cancellation: true, modelSource: 'agent-login',
    billingNote: 'Uses the official Codex CLI login and its applicable account limits.',
    tasks: PIPELINE_TASKS,
  },
  {
    id: 'claude-code-agent', label: 'Claude Code', connectionType: 'subscription-agent', structuredOutput: true,
    streaming: false, cancellation: true, modelSource: 'agent-login',
    billingNote: 'Uses your Claude Code sign-in (run claude once in a terminal) and that account\'s limits. No tools and no project files are given to it.',
    tasks: PIPELINE_TASKS,
  },
  {
    id: 'gemini-cli-agent', label: 'Gemini CLI', connectionType: 'subscription-agent', structuredOutput: true,
    streaming: false, cancellation: true, modelSource: 'agent-login',
    billingNote: 'Uses the official Gemini CLI with the sign-in or API key you set up in it, and that account\'s limits.',
    tasks: PIPELINE_TASKS,
  },
] as const;

const providerIds = new Set<PipelineTextProviderId>(PIPELINE_TEXT_PROVIDERS.map((provider) => provider.id));
let currentProjectOverride: PipelineTextProjectOverride | null = null;
const activeCodexRequests = new Set<string>();
/** The CLI that answers a text request for a subscription-agent provider. */
const agentOf = (providerId: PipelineTextProviderId): 'codex' | 'gemini-cli' | 'claude-code' => (providerId === 'gemini-cli-agent' ? 'gemini-cli' : providerId === 'claude-code-agent' ? 'claude-code' : 'codex');

const safeStorage = () => typeof localStorage === 'undefined' ? null : localStorage;

const normalizeSelection = (value: unknown): PipelineTextSelection | null => {
  if (!value || typeof value !== 'object') return null;
  const input = value as Partial<PipelineTextSelection>;
  if (!input.providerId || !providerIds.has(input.providerId)) return null;
  const modelId = typeof input.modelId === 'string' && input.modelId.trim() ? input.modelId.trim() : undefined;
  const remote = input.providerId === 'local-server' && typeof input.remoteProviderId === 'string' && input.remoteProviderId.trim() ? input.remoteProviderId.trim() : undefined;
  return { providerId: input.providerId, ...(modelId ? { modelId } : {}), ...(remote ? { remoteProviderId: remote } : {}) };
};

/** Global preference, with lossless migration from the earlier default/codex switch. */
export const getPipelineTextSelection = (): PipelineTextSelection => {
  try {
    const stored = safeStorage()?.getItem(SETTINGS_KEY);
    let parsed: PipelineTextSelection | null = null;
    try { parsed = stored ? normalizeSelection(JSON.parse(stored)) : null; } catch { /* migrate legacy value */ }
    if (parsed) return parsed;
    if (safeStorage()?.getItem(LEGACY_KEY) === 'codex') return { providerId: 'codex-agent' };
  } catch { /* use the established provider below */ }
  const local = getLocalLlmConfig();
  return local.textProvider === 'local'
    ? { providerId: 'local-server', modelId: local.model || undefined, ...(local.remoteProviderId ? { remoteProviderId: local.remoteProviderId } : {}) }
    : { providerId: 'gemini-api' };
};

/**
 * The local-model settings that carry a text choice: a hosted provider or saved endpoint (its address, key and model) or the local server.
 * One writer for the choice, so the Models page, the Agents page and Local AI can never disagree (plan 107).
 */
export const localConfigPatchFor = (selection: PipelineTextSelection): Partial<ReturnType<typeof getLocalLlmConfig>> => {
  const remote = selection.remoteProviderId ? resolveTextTarget(selection.remoteProviderId) : undefined;
  if (remote) return { provider: 'openai-compatible', baseUrl: remote.baseUrl, model: selection.modelId || getLocalLlmConfig().model, textProvider: 'local', remoteProviderId: selection.remoteProviderId };
  return { textProvider: 'local', remoteProviderId: undefined, ...(selection.modelId ? { model: selection.modelId } : {}) };
};

export const setPipelineTextSelection = (selection: PipelineTextSelection): PipelineTextSelection => {
  const next = normalizeSelection(selection);
  if (!next) throw new Error('Unsupported pipeline text provider.');
  try {
    safeStorage()?.setItem(SETTINGS_KEY, JSON.stringify(next));
    safeStorage()?.setItem(LEGACY_KEY, next.providerId === 'codex-agent' ? 'codex' : 'default');
  } catch { /* in-memory/test environments may not expose storage */ }
  if (next.providerId === 'local-server') setLocalLlmConfig(localConfigPatchFor(next));
  if (next.providerId === 'gemini-api') setLocalLlmConfig({ textProvider: 'gemini' });
  emitModelChoiceChanged();
  return next;
};

/** Kept for saved preferences and callers introduced before P1-10. */
/** True when a text request with this choice is billed by an outside service (not this computer, not a subscription agent). */
export const isPaidTextSelection = (selection: PipelineTextSelection): boolean => {
  if (selection.providerId === 'gemini-api') return true;
  const remote = selection.remoteProviderId ? resolveTextTarget(selection.remoteProviderId) : undefined;
  if (!remote) return false;
  const checked = validateEndpointBaseUrl(remote.baseUrl);
  return !(checked.ok && checked.local);
};

export const getPipelineTextProvider = (): 'default' | 'codex' => getPipelineTextSelection().providerId === 'codex-agent' ? 'codex' : 'default';
export const setPipelineTextProvider = (provider: 'default' | 'codex') => setPipelineTextSelection(
  provider === 'codex' ? { providerId: 'codex-agent' } : (getLocalLlmConfig().textProvider === 'local'
    ? { providerId: 'local-server', modelId: getLocalLlmConfig().model || undefined }
    : { providerId: 'gemini-api' }),
);

export const setCurrentProjectTextOverride = (override: PipelineTextProjectOverride | null | undefined) => {
  currentProjectOverride = override?.enabled && normalizeSelection(override.selection)
    ? { enabled: true, selection: normalizeSelection(override.selection)! }
    : null;
};

export const getResolvedPipelineTextSelection = (): { selection: PipelineTextSelection; source: 'project' | 'global' } => currentProjectOverride
  ? { selection: currentProjectOverride.selection, source: 'project' }
  : { selection: getPipelineTextSelection(), source: 'global' };

export const describePipelineTextSelection = (selection = getResolvedPipelineTextSelection().selection) => {
  const provider = PIPELINE_TEXT_PROVIDERS.find((entry) => entry.id === selection.providerId)!;
  const local = getLocalLlmConfig();
  const remoteLabel = selection.remoteProviderId ? resolveTextTarget(selection.remoteProviderId)?.label || selection.remoteProviderId : '';
  if (remoteLabel) return `${remoteLabel} · ${selection.modelId || local.model || 'model not selected'} · api-key`;
  const model = selection.modelId || (selection.providerId === 'local-server' ? local.model : selection.providerId === 'codex-agent' || selection.providerId === 'gemini-cli-agent' || selection.providerId === 'claude-code-agent' ? 'CLI selected model' : 'Studio Gemini model');
  return `${provider.label} · ${model || 'model not selected'} · ${provider.connectionType}`;
};

export const getPipelineTextAvailability = (selection = getResolvedPipelineTextSelection().selection) => {
  if (selection.providerId === 'gemini-api') {
    const configured = typeof localStorage !== 'undefined' && Boolean(localStorage.getItem('gemini_api_key'));
    return { available: configured || Boolean(process.env.API_KEY), reason: configured || process.env.API_KEY ? '' : 'Add a Gemini API key in Settings.' };
  }
  if (selection.providerId === 'local-server') {
    if (selection.remoteProviderId) {
      const remote = resolveTextTarget(selection.remoteProviderId);
      if (!remote) return { available: false, reason: `${selection.remoteProviderId} is not available any more. Choose another text model in Settings, AI providers, Models.` };
      const ready = Boolean(remote.apiKey) || remote.local;
      return { available: ready, reason: ready ? '' : `Add an API key for ${remote.label} in Settings, AI providers.` };
    }
    const config = getLocalLlmConfig();
    return { available: isLocalLlmReady(config), reason: isLocalLlmReady(config) ? '' : 'Choose a text model in Settings, AI providers, Models, or start your local server.' };
  }
  const bridge = typeof window !== 'undefined' && Boolean((window as any).electron?.localAgents?.generateText);
  const name = selection.providerId === 'gemini-cli-agent' ? 'Gemini CLI' : selection.providerId === 'claude-code-agent' ? 'Claude Code' : 'Codex';
  return { available: bridge, reason: bridge ? '' : `Install and sign in to ${name} from Settings → Agents.` };
};

export const supportsPipelineTextTask = (selection: PipelineTextSelection, task: PipelineTextTask) => PIPELINE_TEXT_PROVIDERS
  .find((provider) => provider.id === selection.providerId)?.tasks.includes(task) === true;

/** True when the chosen text provider is a signed-in CLI agent (Codex, Gemini CLI or Claude Code), which needs no Gemini key. */
export const isAgentTextReady = () => {
  const { providerId } = getResolvedPipelineTextSelection().selection;
  return (providerId === 'codex-agent' || providerId === 'gemini-cli-agent' || providerId === 'claude-code-agent')
    && getPipelineTextAvailability({ providerId }).available;
};

export const isCodexTextReady = () => getResolvedPipelineTextSelection().selection.providerId === 'codex-agent'
  && getPipelineTextAvailability({ providerId: 'codex-agent' }).available;

export const canUsePipelineText = (params: any) => isLocalServable(params)
  && !params.config?.tools?.length
  && !JSON.stringify(params.contents || '').match(/"(?:inlineData|fileData|functionCall|functionResponse)"\s*:/);
export const canUseCodexText = canUsePipelineText;

export type PipelineTextErrorKind = 'cancelled' | 'timeout' | 'quota' | 'disconnected' | 'malformed-output' | 'provider';
export const classifyPipelineTextError = (error: unknown): { kind: PipelineTextErrorKind; message: string; recoverable: true } => {
  const message = error instanceof Error ? error.message : String(error);
  const lower = message.toLowerCase();
  const kind: PipelineTextErrorKind = /cancel/.test(lower) ? 'cancelled'
    : /timed out|timeout/.test(lower) ? 'timeout'
      : /quota|429|resource_exhausted|limit/.test(lower) ? 'quota'
        : /sign in|not installed|disconnect|econn|network|fetch/.test(lower) ? 'disconnected'
          : /invalid json|malformed/.test(lower) ? 'malformed-output'
            : 'provider';
  return { kind, message, recoverable: true };
};

/**
 * Errors that repeating the request cannot fix (the CLI is not signed in or not installed, the request was
 * cancelled). Retrying these only made the user wait for the same answer.
 */
export const isPermanentPipelineTextError = (error: unknown): boolean =>
  /not signed in|sign-in was refused|is not installed|cancelled|Invalid pipeline text request/i.test(error instanceof Error ? error.message : String(error));

export const cancelActivePipelineTextRequests = async () => {
  const api = typeof window !== 'undefined' ? (window as any).electron?.localAgents : null;
  const ids = [...activeCodexRequests];
  await Promise.all(ids.map((requestId) => api?.cancelText?.({ requestId })));
  return ids.length;
};

const validateJsonValue = (value: unknown, schema: any, path = 'result'): string[] => {
  if (!schema || typeof schema !== 'object') return [];
  const expected = String(schema.type || '').toLowerCase();
  if (expected === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [`${path} must be an object.`];
    const errors: string[] = [];
    for (const key of Array.isArray(schema.required) ? schema.required : []) if (!(key in (value as any))) errors.push(`${path}.${key} is required.`);
    for (const [key, child] of Object.entries(schema.properties || {})) if (key in (value as any)) errors.push(...validateJsonValue((value as any)[key], child, `${path}.${key}`));
    return errors;
  }
  if (expected === 'array') return Array.isArray(value) ? value.flatMap((entry, index) => validateJsonValue(entry, schema.items, `${path}[${index}]`)) : [`${path} must be an array.`];
  if (expected === 'string' && typeof value !== 'string') return [`${path} must be a string.`];
  if ((expected === 'number' || expected === 'integer') && (typeof value !== 'number' || !Number.isFinite(value))) return [`${path} must be a number.`];
  if (expected === 'boolean' && typeof value !== 'boolean') return [`${path} must be true or false.`];
  return [];
};

const cleanJsonText = (text: string, expectJson: boolean, schema?: any) => {
  const cleaned = expectJson ? text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim() : text;
  if (expectJson) {
    try {
      const parsed = JSON.parse(cleaned);
      const errors = validateJsonValue(parsed, schema);
      if (errors.length) throw new Error(errors.slice(0, 5).join(' '));
    } catch (error) {
      throw new Error(`The selected text provider returned malformed structured output. The existing production plan was not changed. ${error instanceof Error ? error.message : ''}`.trim());
    }
  }
  return cleaned;
};

const toGeminiResponse = (text: string, modelVersion: string) => ({
  text,
  candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }],
  modelVersion,
});

/**
 * Fails at once, with the reason, when the chosen CLI is installed but not signed in. Without this the request
 * went to the CLI, which retried for minutes before the same answer came back.
 */
export const assertAgentSignedIn = async (providerId: PipelineTextProviderId) => {
  const agent = agentOf(providerId);
  const list = (window as any).electron?.localAgents?.list;
  if (typeof list !== 'function') return;
  let agents: Array<{ id: string; installed?: boolean; login?: string }> = [];
  try { agents = await list(); } catch { return; }
  const entry = agents.find((item) => item.id === agent);
  if (!entry || !entry.installed || entry.login !== 'unknown') return;
  const name = agent === 'claude-code' ? 'Claude Code' : agent === 'gemini-cli' ? 'Gemini CLI' : 'Codex';
  const how = agent === 'claude-code' ? 'Run `claude` in a terminal once and sign in' : agent === 'gemini-cli' ? 'Run `gemini` in a terminal once and sign in, or set GEMINI_API_KEY' : 'Run `codex login` in a terminal';
  throw new Error(`${name} is installed but not signed in on this computer. ${how}, or choose another text provider in Settings.`);
};

/** Route eligible text-only calls through the explicit selection, without paid fallback. */
export const withPipelineText = (ai: GoogleGenAI): GoogleGenAI => {
  const marked = ai as GoogleGenAI & { __pipelineText?: boolean };
  if (marked.__pipelineText) return ai;
  const original = ai.models.generateContent.bind(ai.models);
  (ai.models as any).generateContent = async (params: any) => {
    if (!canUsePipelineText(params)) return original(params);
    const { selection } = getResolvedPipelineTextSelection();
    const availability = getPipelineTextAvailability(selection);
    if (!availability.available) throw new Error(availability.reason);
    const expectJson = params.config?.responseMimeType === 'application/json';
    if (selection.providerId === 'local-server') {
      const response = await generateContentWithLocalLlm(params, { ...getLocalLlmConfig(), ...(selection.modelId ? { model: selection.modelId } : {}), ...(selection.remoteProviderId ? localConfigPatchFor(selection) : { remoteProviderId: undefined }), textProvider: 'local' });
      if (!expectJson) return response;
      const request = buildChatCompletionRequest(params, selection.modelId || getLocalLlmConfig().model, getLocalLlmConfig().provider);
      const cleaned = cleanJsonText(response.text || '', true, request.response_format?.json_schema?.schema);
      return { ...response, text: cleaned };
    }
    if (selection.providerId === 'codex-agent' || selection.providerId === 'gemini-cli-agent' || selection.providerId === 'claude-code-agent') {
      const request = buildChatCompletionRequest(params, selection.modelId || agentOf(selection.providerId), 'openai-compatible');
      const requestId = `pipeline-text-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      activeCodexRequests.add(requestId);
      const signal: AbortSignal | undefined = params.config?.abortSignal;
      if (signal?.aborted) throw new Error('Pipeline text request cancelled.');
      const cancel = () => { void (window as any).electron.localAgents.cancelText?.({ requestId }); };
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        await assertAgentSignedIn(selection.providerId);
        // The check above takes a moment; a cancel that arrived meanwhile must stop the request before it starts.
        if (signal?.aborted) throw new Error('Pipeline text request cancelled.');
        const { text } = await (window as any).electron.localAgents.generateText({
          prompt: JSON.stringify({ messages: request.messages, response_format: request.response_format }),
          requestId,
          agent: agentOf(selection.providerId),
          timeoutMs: Math.min(600000, Math.max(1000, Number(params.config?.timeoutMs) || 600000)),
        });
        const schema = request.response_format?.json_schema?.schema;
        const cleaned = cleanJsonText(text, expectJson, schema);
        return toGeminiResponse(cleaned, selection.modelId || (selection.providerId === 'gemini-cli-agent' ? 'gemini-cli' : selection.providerId === 'claude-code-agent' ? 'claude-code' : 'codex-cli'));
      } catch (error) {
        // Electron prefixes errors from the main process with its own wording; show only the reason.
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(message.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, ''));
      } finally {
        activeCodexRequests.delete(requestId);
        signal?.removeEventListener('abort', cancel);
      }
    }
    return original({ ...params, config: { ...(params.config || {}), __pipelineTextProvider: 'gemini-api' } });
  };
  marked.__pipelineText = true;
  return ai;
};
