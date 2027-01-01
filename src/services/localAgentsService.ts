import { withAgentCall } from './agentCall.ts';
import { getAssistantHost, registerAssistantTurnUndo, type AssistantTurnStep } from './assistantRunner.ts';
import type { FunctionDeclaration } from '@google/genai';

/**
 * Local coding agents (Claude Code, Codex) driven over ACP from the Electron
 * main process (electron/local-agents.js). They sign in with their own CLI login;
 * the editor never sees a token. The editor's tools are offered to them through a
 * local MCP server, registered from the renderer via `registerStudioTools`.
 */

export type LocalAgentId = 'claude-code' | 'codex' | 'gemini-cli';

export type LocalAgentInfo = {
  id: LocalAgentId;
  label: string;
  installed: boolean;
  binary: string | null;
  version: string | null;
  adapterAvailable: boolean;
  login: 'signed-in' | 'likely' | 'unknown';
  loginHint: string;
  running: boolean;
  /** Running sessions with the permission policy each one has right now. */
  sessions?: LocalAgentSessionInfo[];
};

export type AgentPermissionPolicy = 'ask' | 'allow';
export type LocalAgentSessionInfo = { contextId: string; policy: AgentPermissionPolicy; cwd: string | null };
export type AgentActivityEntry = { time: string; agent: string; contextId?: string; event: string; policy?: string; decision?: string; tool?: string; toolKind?: string; option?: string; cwd?: string; detail?: string };
export type AgentRootsInfo = { project: string | null; workspace: string; added: string[] };

export type AcpToolCallUpdate = {
  toolCallId: string;
  title?: string | null;
  kind?: string | null;
  status?: 'pending' | 'in_progress' | 'completed' | 'failed' | null;
  content?: Array<{ type: string; content?: { type: string; text?: string }; text?: string }> | null;
};

export type LocalAgentEvent =
  | { type: 'update'; agent: LocalAgentId; contextId?: string; sessionId: string; update: { sessionUpdate: 'agent_message_chunk' | 'agent_thought_chunk' | 'user_message_chunk'; content: { type: 'text'; text: string } | { type: string } } | ({ sessionUpdate: 'tool_call' | 'tool_call_update' } & AcpToolCallUpdate) | { sessionUpdate: 'plan'; entries: Array<{ content: string; status: string; priority?: string }> } | { sessionUpdate: string; [key: string]: unknown } }
  | { type: 'permission'; agent: LocalAgentId; contextId?: string; requestId: string; toolCall: AcpToolCallUpdate; options: Array<{ optionId: string; name: string; kind: 'allow_once' | 'allow_always' | 'reject_once' | 'reject_always' }> }
  | { type: 'turn'; agent: LocalAgentId; contextId?: string; phase: 'start' | 'end' | 'error'; stopReason?: string; error?: string }
  | { type: 'session'; agent: LocalAgentId; contextId?: string; sessionId: string }
  | { type: 'models'; agent: LocalAgentId; contextId?: string; current: string | null; models: Array<{ value: string; name: string }> }
  | { type: 'policy'; agent: LocalAgentId; contextId?: string; policy: AgentPermissionPolicy }
  | { type: 'exit'; agent: LocalAgentId; contextId?: string; code: number | null }
  | { type: 'log'; agent: LocalAgentId; contextId?: string; text: string };

type LocalAgentsBridge = {
  list: () => Promise<LocalAgentInfo[]>;
  probe?: (payload: { command: string }) => Promise<{ ok: boolean; found: boolean; path?: string | null; error?: string }>;
  prompt: (payload: { agent: LocalAgentId; text: string; cwd?: string | null; permissionPolicy?: 'ask' | 'allow'; contextId?: string; model?: string }) => Promise<{ ok: true; stopReason?: string }>;
  cancel: (payload: { agent: LocalAgentId; contextId?: string }) => Promise<{ ok: boolean }>;
  stop: (payload: { agent: LocalAgentId; contextId?: string }) => Promise<{ ok: boolean }>;
  answerPermission: (payload: { agent: LocalAgentId; contextId?: string; requestId: string; optionId: string }) => Promise<{ ok: boolean }>;
  openLogin: (payload: { agent: LocalAgentId }) => Promise<{ ok: boolean; hint?: string }>;
  setPolicy?: (payload: { agent: LocalAgentId; contextId?: string; policy: AgentPermissionPolicy }) => Promise<{ ok: boolean; changed?: number; error?: string }>;
  roots?: () => Promise<AgentRootsInfo>;
  addRoot?: () => Promise<{ ok: boolean; canceled?: boolean; error?: string; roots?: string[] }>;
  removeRoot?: (payload: { folder: string }) => Promise<{ ok: boolean; roots?: string[] }>;
  activity?: (payload?: { limit?: number }) => Promise<{ entries: AgentActivityEntry[]; filePath: string }>;
  activityText?: () => Promise<string>;
  onEvent: (callback: (event: LocalAgentEvent) => void) => () => void;
};

type StudioToolSource = 'mcp' | 'api' | 'agent';
type StudioToolsBridge = {
  register: (tools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>) => Promise<{ ok: boolean; count: number }>;
  onCall: (callback: (call: { callId: string; name: string; args: Record<string, unknown>; source?: StudioToolSource; contextId?: string | null; expiresAt?: number }) => void) => () => void;
  reply: (payload: { callId: string; result?: unknown; error?: string }) => void;
};

// Window.electron is typed twice in this codebase; read through any like the sibling services.
const agentsApi = (): LocalAgentsBridge | undefined => (typeof window !== 'undefined' ? (window as any).electron?.localAgents : undefined);
const toolsApi = (): StudioToolsBridge | undefined => (typeof window !== 'undefined' ? (window as any).electron?.studioTools : undefined);

export const isLocalAgentsAvailable = () => Boolean(agentsApi());

/** Step 1 of the check of a new CLI: whether this command name is on this computer. Only looks; never runs it. */
export const probeLocalAgentCommand = async (command: string): Promise<{ found: boolean | null; path?: string | null; error?: string }> => {
  const probe = agentsApi()?.probe;
  if (!probe) return { found: null, error: 'Checking a tool needs the desktop app.' };
  try { const result = await probe({ command }); return result.ok ? { found: result.found, path: result.path } : { found: null, error: result.error }; } catch (error) { return { found: null, error: error instanceof Error ? error.message : String(error) }; }
};

export const listLocalAgents = async (): Promise<LocalAgentInfo[]> => {
  const api = agentsApi();
  if (!api) return [];
  try { return await api.list(); } catch { return []; }
};

export const promptLocalAgent = (payload: { agent: LocalAgentId; text: string; cwd?: string | null; permissionPolicy?: 'ask' | 'allow'; contextId?: string; model?: string }) => {
  const api = agentsApi();
  if (!api) throw new Error('Local agents are only available in the desktop app.');
  return api.prompt(payload);
};

export const cancelLocalAgent = (agent: LocalAgentId, contextId?: string) => agentsApi()?.cancel({ agent, contextId });
export const stopLocalAgent = (agent: LocalAgentId, contextId?: string) => agentsApi()?.stop({ agent, contextId });
export const answerLocalAgentPermission = (agent: LocalAgentId, requestId: string, optionId: string, contextId?: string) => { pendingPermissions.delete(permissionKey(agent, contextId)); pendingPermissions.delete(permissionKey(agent)); return agentsApi()?.answerPermission({ agent, contextId, requestId, optionId }); };
export const setLocalAgentPolicy = (agent: LocalAgentId, policy: AgentPermissionPolicy, contextId?: string) => agentsApi()?.setPolicy?.({ agent, contextId, policy });
export const getLocalAgentRoots = async (): Promise<AgentRootsInfo | null> => { try { return (await agentsApi()?.roots?.()) ?? null; } catch { return null; } };
export const addLocalAgentRoot = () => agentsApi()?.addRoot?.();
export const removeLocalAgentRoot = (folder: string) => agentsApi()?.removeRoot?.({ folder });
export const getLocalAgentActivity = async (limit = 100): Promise<{ entries: AgentActivityEntry[]; filePath: string } | null> => { try { return (await agentsApi()?.activity?.({ limit })) ?? null; } catch { return null; } };
export const getLocalAgentActivityText = async (): Promise<string> => { try { return (await agentsApi()?.activityText?.()) ?? ''; } catch { return ''; } };
export const openLocalAgentLogin = (agent: LocalAgentId) => agentsApi()?.openLogin({ agent });
export const onLocalAgentEvent = (callback: (event: LocalAgentEvent) => void): (() => void) => {
  trackPendingPermissions();
  return agentsApi()?.onEvent(callback) || (() => undefined);
};

// A permission request outlives the panel that first showed it: the assistant exists as a popup
// and as a full page, and switching between them remounts it. The request is kept here until it
// is answered or its turn ends, so the newly shown panel can put the prompt back.
export type LocalAgentPermissionRequest = Extract<LocalAgentEvent, { type: 'permission' }>;
const pendingPermissions = new Map<string, LocalAgentPermissionRequest>();
const permissionKey = (agent: LocalAgentId, contextId?: string) => `${agent}\u0000${contextId || ''}`;
let permissionTrackingStarted = false;
const trackPendingPermissions = () => {
  if (permissionTrackingStarted) return;
  const api = agentsApi();
  if (!api) return;
  permissionTrackingStarted = true;
  api.onEvent((event) => {
    if (event.type === 'permission') pendingPermissions.set(permissionKey(event.agent, event.contextId), event);
    else if ((event.type === 'turn' && event.phase !== 'start') || event.type === 'exit') {
      // A turn that ended, failed or was cancelled can no longer be answered.
      for (const [key, pending] of pendingPermissions) {
        if (pending.agent === event.agent && (!event.contextId || !pending.contextId || pending.contextId === event.contextId)) pendingPermissions.delete(key);
      }
    }
  });
};
/** The permission request still waiting for an answer in this conversation, if any. */
export const getPendingLocalAgentPermission = (agent: LocalAgentId, contextId?: string): LocalAgentPermissionRequest | null => {
  trackPendingPermissions();
  return pendingPermissions.get(permissionKey(agent, contextId)) || pendingPermissions.get(permissionKey(agent)) || null;
};

/**
 * Whether an agent counts as a connected provider: installed, runnable, and with a sign-in found.
 * An agent whose sign-in cannot be detected is not counted, so the totals never overstate.
 */
export const isLocalAgentConnected = (agent: LocalAgentInfo) => agent.installed && agent.adapterAvailable && agent.login !== 'unknown';

/**
 * The backend a new conversation starts on: Gemini when it has a key, otherwise the first local
 * agent that can actually run (signed-in ones first), so the first message does not fail on a
 * missing key.
 */
export const pickDefaultAssistantBackend = (geminiReady: boolean, agents: LocalAgentInfo[]): 'gemini' | LocalAgentId => {
  if (geminiReady) return 'gemini';
  const usable = agents.filter((agent) => agent.installed && agent.adapterAvailable);
  return (usable.find((agent) => agent.login === 'signed-in') || usable.find((agent) => agent.login === 'likely') || usable[0])?.id || 'gemini';
};

/** Gemini's FunctionDeclaration schema uses upper-case Type enums; MCP wants plain JSON Schema. */
const toJsonSchema = (schema: any): any => {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(toJsonSchema);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'type' && typeof value === 'string') out.type = value.toLowerCase();
    else if (key === 'properties' && value && typeof value === 'object') out.properties = Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, toJsonSchema(v)]));
    else if (key === 'items') out.items = toJsonSchema(value);
    else if (key === 'nullable') continue;
    else out[key] = value;
  }
  return out;
};

// Active CLI agent turns (Claude Code, Codex, Gemini CLI): wait for their own project before executing tools,
// and record before/after snapshots so "Undo this turn" works just like the built-in assistant (APP-1289).
type ActiveCliTurn = { projectId: string; steps: AssistantTurnStep[]; ended: boolean };
const activeCliTurns = new Map<string, ActiveCliTurn>();
const clonePartsForUndo = (parts: ReturnType<NonNullable<ReturnType<typeof getAssistantHost>>['parts']>) => {
  const { usageLedger: _spent, ...rest } = parts;
  return JSON.parse(JSON.stringify(rest));
};
export const beginLocalAgentTurn = (contextId: string, projectId: string) => {
  const turn: ActiveCliTurn = { projectId, steps: [], ended: false };
  activeCliTurns.set(contextId, turn);
  return {
    finish: (lastReplyId: string | null | undefined) => {
      turn.ended = true;
      activeCliTurns.delete(contextId);
      registerAssistantTurnUndo(lastReplyId, turn.projectId, turn.steps);
    },
  };
};
export const isLocalAgentTurnActive = (contextId: string): boolean => activeCliTurns.has(contextId);

/**
 * Publish the assistant's tools to the local MCP server and serve calls from it.
 * Returns an unsubscribe function; call again whenever the tool set changes.
 */
export const registerStudioTools = (
  tools: Array<FunctionDeclaration | { name: string; description?: string; parameters?: unknown }>,
  executor: { [name: string]: Function },
): (() => void) => {
  const api = toolsApi();
  if (!api) return () => undefined;
  const list = tools.map((tool) => ({
    name: tool.name || 'tool',
    description: tool.description || '',
    inputSchema: toJsonSchema(tool.parameters) || { type: 'object', properties: {} },
  }));
  void api.register(list);
  return api.onCall(async ({ callId, name, args, source, contextId, expiresAt }) => {
    const fn = executor[name];
    if (!fn) { api.reply({ callId, error: `Unknown tool: ${name}` }); return; }
    // A call that reaches the page only after its caller was told it timed out is dropped.
    if (expiresAt && Date.now() >= expiresAt) { api.reply({ callId, error: `${name} was not run: the editor got to it after the caller had stopped waiting.` }); return; }
    const cliTurn = contextId ? activeCliTurns.get(contextId) : undefined;
    if (cliTurn) {
      const deadline = expiresAt ? expiresAt - 250 : Date.now() + 120_000;
      while (!cliTurn.ended && (!getAssistantHost() || getAssistantHost()!.projectId !== cliTurn.projectId)) {
        if (Date.now() >= deadline) {
          api.reply({ callId, error: `${name} was paused because another project is open. Reopen the conversation's project and try again.` });
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      if (cliTurn.ended) { api.reply({ callId, error: `${name} was not run: the agent turn has already ended.` }); return; }
    }
    const hostBefore = cliTurn ? getAssistantHost() : null;
    const before = hostBefore && cliTurn && hostBefore.projectId === cliTurn.projectId ? clonePartsForUndo(hostBefore.parts()) : null;
    try {
      const result = await withAgentCall(() => fn(args || {}, { source: source || 'agent', contextId: contextId || undefined }));
      api.reply({ callId, result: result ?? { ok: true } });
    } catch (error) {
      api.reply({ callId, error: error instanceof Error ? error.message : String(error) });
    } finally {
      if (cliTurn && before) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        const hostAfter = getAssistantHost();
        if (hostAfter && hostAfter.projectId === cliTurn.projectId) {
          const after = clonePartsForUndo(hostAfter.parts());
          if (JSON.stringify(after) !== JSON.stringify(before)) cliTurn.steps.push({ before, after });
        }
      }
    }
  });
};
