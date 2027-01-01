import { assistantTurn, canUndoTurn, runAssistantTurn, stopAssistantTurn, subscribeAssistantTurns, undoAssistantTurn } from '../services/assistantRunner';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { noteUserMessage } from '../services/agentCall';
import { smallAttachment } from '../services/attachmentShrink';
import { isAgentReplyRecorded, recordAgentReply } from '../services/agentReplyRecorder';
import { ChatMessage } from '../types';
import { runChat, analyzeImage } from '../services/geminiService';
import { MagicWandIcon, UploadIcon } from './icons';
import { fileToBase64 } from '../utils/helpers';
import {
  ASSISTANT_ATTACHMENT_ACCEPT,
  MAX_ATTACHED_DOCUMENTS,
  attachmentKind,
  clipDocumentText,
  composeMessageWithDocuments,
  formatFileSize,
  type AttachedDocument,
} from '../services/assistantAttachments';
import { FunctionDeclaration } from '@google/genai';
import {
  answerLocalAgentPermission,
  cancelLocalAgent,
  isLocalAgentsAvailable,
  listLocalAgents,
  onLocalAgentEvent,
  getPendingLocalAgentPermission,
  beginLocalAgentTurn,
  promptLocalAgent,
  type LocalAgentEvent,
  type LocalAgentId,
  type LocalAgentInfo,
} from '../services/localAgentsService';
import {
  ASSISTANT_STORE_CHANGED_EVENT,
  archiveAssistantThread,
  createAssistantThread,
  deleteAssistantProject,
  deleteAssistantProjects,
  deleteAssistantThread,
  listAssistantCleanupCandidates,
  ensureAssistantProject,
  groupAssistantThreads,
  exportAssistantThread,
  importLegacyAssistantThread,
  loadAssistantConversationStore,
  saveAssistantConversationStore,
  setActiveAssistantThread,
  updateAssistantThread,
  type AssistantAttachment,
  type AssistantConversationStore,
  type AssistantThread,
} from '../services/assistantConversations';
import {
  ASSISTANT_PROVIDER_GROUPS, describeAgentError, isAssistantAgentProvider, listAssistantModels, listAssistantProviders, loadLastAssistantBackend, loadReportedAgentModels,
  resolveAssistantBackend, saveLastAssistantBackend, saveReportedAgentModels,
  type AssistantBackendChoice, type AssistantProviderId, type ReportedAgentModels,
} from '../services/assistantBackends';
import { getLocalLlmConfig, isLocalLlmReady, onLocalLlmConfigChange } from '../services/localLlmService';
import { confirmAction, notify, promptText } from '../services/appDialogs';

type AgentChoice = AssistantProviderId;

interface AIAssistantProps {
  apiKeyReady: boolean;
  tools: FunctionDeclaration[];
  toolExecutor: { [key: string]: Function };
  context?: string;
  onUserTurnStart?: (message: string) => void;
  /** Text placed in the input for the user to review and send (nonce re-applies the same text). */
  prefill?: { text: string; nonce: number } | null;
  surface?: 'workspace' | 'popup' | 'embedded';
  projectLabel?: string;
  projectId?: string;
  /** Folder of the open project, remembered with its chats so they can be opened from elsewhere. */
  projectPath?: string | null;
  /** Folder of a project known only by its chat id (looked up in the recent projects). */
  resolveProjectPath?: (projectId: string) => string | undefined;
  /** Whether a folder still holds a project; used to find chats whose project is gone. */
  projectFolderExists?: (path: string) => Promise<boolean>;
  /** Open another project to continue one of its chats. Resolves false when the user declines or it fails. */
  onOpenProjectChat?: (target: { projectId: string; path: string; label: string; threadTitle: string }) => Promise<boolean>;
  onOpenWorkspace?: () => void;
  onOpenPopup?: () => void;
  onClose?: () => void;
  agentControl?: React.ReactNode;
  onConversationContextChange?: (context: { projectId: string; threadId: string; contextId: string; title: string }) => void;
}

type AssistantMode = 'chat' | 'search' | 'maps' | 'thinking';
type AssistantAction = {
  id: string;
  label: string;
  tool?: string;
  args?: Record<string, any>;
  prompt?: string;
};
type WalkthroughStep = {
  id: string;
  title: string;
  description: string;
  action?: AssistantAction;
};

const STORAGE_KEYS = {
  coach: 'assistant_coach_enabled_v1',
  step: 'assistant_walkthrough_step_v1',
  tip: 'assistant_tip_index_v1',
  intro: 'assistant_intro_v1',
  memory: 'assistant_behavior_memory_v1',
};

const API_SETUP_GUIDE = [
  'Gemini: https://aistudio.google.com/app/apikey',
  'Replicate: https://replicate.com/account/api-tokens',
  'FAL: https://fal.ai/dashboard/api-keys',
  'xAI: https://console.x.ai/',
  'ElevenLabs: https://elevenlabs.io/app/settings/api-keys',
  'World Labs: https://platform.worldlabs.ai/',
  'Sonauto: https://treblo.com/developers',
].join('\n');

const ASSISTANT_SYSTEM_INSTRUCTION = `You are the AI Studio Assistant for AI Video Production Editor.
You are available in every workspace and should act like a practical production copilot.
When the user asks for an action, execute available tools directly whenever possible.
Only use studioAgent tools when the user explicitly asks for the agent or says to run something via the agent.
When the user explicitly asks to control the app through the assistant via the agent, prefer the studioAgent tools for workspace, phase, clip, research, and image actions.
If a studioAgent tool reports that approval is required, tell the user clearly and wait.
If approval is pending and the user confirms, call approveStudioAgentAction.
Treat clear confirmations like "retry", "run it", "go ahead", "do it", or "use the agent" as approval for the currently pending studioAgent action. Do not force the user to repeat a specific magic phrase.
If approval is pending and the user cancels or says stop, call rejectStudioAgentAction.
Project Hub > Script is the script panel for the project.
For end-to-end production requests, prefer studioAgentRunProjectWorkflow first. If a run queue already exists and is incomplete, prefer studioAgentResumeTaskQueue instead of restarting the workflow.
If you are not using the bundled workflow tool, prefer this order when appropriate: studioAgentWriteProjectScript -> studioAgentImproveProjectScript -> studioAgentGenerateProjectConcepts -> studioAgentRunDirectorPass -> studioAgentApplyDirectorTreatment -> studioAgentGenerateStoryboardImages -> studioAgentGenerateStoryboardVideos.
If the user asks you to set up a whole project from one prompt, execute the full project workflow step by step instead of just describing it.
When the user asks for Moodboard internet research, use the researchMoodboardFrames tool.
When the user asks for API setup, call getApiSetupStatus first, then explain missing keys and offer openApiProviderWebsite.
Keep replies concise, concrete, and production-focused unless the user asks for details.`;

const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    id: 'project',
    title: 'Create or open a project',
    description: 'Use Project Hub to set title, script, collaborators, and sync.',
    action: { id: 'open-project', label: 'Open Project Hub', tool: 'navigateWorkspace', args: { workspace: 'PROJECT' } },
  },
  {
    id: 'import',
    title: 'Import footage and audio',
    description: 'Bring assets into the project and keep them organized.',
    action: { id: 'open-import', label: 'Open Import', tool: 'navigateWorkspace', args: { workspace: 'IMPORT' } },
  },
  {
    id: 'image-gen',
    title: 'Generate look development',
    description: 'Use Image Gen and Moodboard to lock style before video generation.',
    action: { id: 'open-image-gen', label: 'Open Image Gen', tool: 'navigateWorkspace', args: { workspace: 'IMAGE_GEN' } },
  },
  {
    id: 'moodboard',
    title: 'Build moodboard references',
    description: 'Collect references, categorize them, and keep visual direction consistent.',
    action: { id: 'open-moodboard', label: 'Open Moodboard', tool: 'navigateWorkspace', args: { workspace: 'MOODBOARD' } },
  },
  {
    id: 'review',
    title: 'Review and iterate',
    description: 'Collect feedback, lock shots, and adjust decisions.',
    action: { id: 'open-review', label: 'Open Review', tool: 'navigateWorkspace', args: { workspace: 'REVIEW' } },
  },
];

const COACH_TIPS = [
  'Tip: Use Space to play/pause, C to cut, T to trim, Del to delete.',
  'Tip: Build moodboard references before batch-generating storyboard shots.',
  'Tip: Keep 4-12 references per category and remove off-style images.',
  'Tip: Use Moodboard research with a clear query like "cinematic dusk rain lighting".',
  'Tip: If generation drifts, tighten prompt + reference set before retrying.',
];

const QUICK_ACTIONS: AssistantAction[] = [
  { id: 'open-project', label: 'My Project', tool: 'navigateWorkspace', args: { workspace: 'PROJECT' } },
  { id: 'open-image-gen', label: 'Make Image', tool: 'navigateWorkspace', args: { workspace: 'IMAGE_GEN' } },
  { id: 'open-video-gen', label: 'Make Video', tool: 'navigateWorkspace', args: { workspace: 'VIDEO_GEN' } },
  { id: 'open-moodboard', label: 'Moodboard', tool: 'navigateWorkspace', args: { workspace: 'MOODBOARD' } },
  { id: 'open-settings', label: 'Settings', tool: 'openSettings' },
  { id: 'setup-check', label: 'Check Setup', tool: 'runSetupCheck' },
  { id: 'open-gemini-keys', label: 'Get Gemini Key', tool: 'openApiProviderWebsite', args: { provider: 'gemini' } },
  { id: 'open-fal-keys', label: 'FAL Key', tool: 'openApiProviderWebsite', args: { provider: 'fal' } },
  { id: 'open-replicate-keys', label: 'Replicate Key', tool: 'openApiProviderWebsite', args: { provider: 'replicate' } },
  { id: 'open-sonauto-keys', label: 'Sonauto Key', tool: 'openApiProviderWebsite', args: { provider: 'sonauto' } },
  { id: 'research-lighting', label: 'Get Lighting Ideas', tool: 'researchMoodboardFrames', args: { query: 'cinematic lighting references', categoryId: 'lighting', maxResults: 8 } },
];

const QUICK_PROMPTS: AssistantAction[] = [
  { id: 'prompt-walkthrough', label: 'How do I start?', prompt: 'I\'m new here. Give me a simple step-by-step guide to make my first video.' },
  { id: 'prompt-next', label: 'What\'s next?', prompt: 'Based on where I am, what is the best next step I should take?' },
  { id: 'prompt-moodboard', label: 'Give me inspiration', prompt: 'Give me 6 creative ideas and visual mood references for my project.' },
  { id: 'prompt-api', label: 'Help me set up AI keys', prompt: 'Check my API setup status and guide me through connecting the tools I need.' },
  { id: 'prompt-assistant-memory', label: 'Personalize the assistant', prompt: 'Ask me a few questions about my project style, then remember my preferences.' },
];

const buildMessage = (
  role: ChatMessage['role'],
  text: string,
  extras?: Partial<ChatMessage>
): ChatMessage => ({
  id: `${role}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
  role,
  text,
  createdAt: new Date().toISOString(),
  ...extras,
});

const getToolCallName = (toolCall: any): string | undefined => {
  if (!toolCall || typeof toolCall !== 'object') return undefined;
  if (toolCall.functionCall && typeof toolCall.functionCall === 'object') {
    return typeof toolCall.functionCall.name === 'string' ? toolCall.functionCall.name : undefined;
  }
  return typeof toolCall.name === 'string' ? toolCall.name : undefined;
};

const extractFunctionCallParts = (response: any): any[] => {
  const parts = response?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return [];
  return parts
    .filter((part: any) => part?.functionCall && typeof part.functionCall === 'object')
    .map((part: any) => ({
      functionCall: {
        id: typeof part.functionCall.id === 'string' ? part.functionCall.id : undefined,
        name: typeof part.functionCall.name === 'string' ? part.functionCall.name : undefined,
        args: part.functionCall.args && typeof part.functionCall.args === 'object' ? part.functionCall.args : {},
      },
      thought: part.thought === true ? true : undefined,
      thoughtSignature: typeof part.thoughtSignature === 'string' ? part.thoughtSignature : undefined,
    }))
    .filter((part: any) => typeof part.functionCall.name === 'string' && part.functionCall.name.length > 0);
};

const extractGrounding = (response: any): ChatMessage['grounding'] => {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return undefined;
  const links = chunks
    .map((chunk: any) => {
      const uri = chunk?.web?.uri;
      if (!uri) return null;
      return { uri, title: chunk?.web?.title || uri };
    })
    .filter((entry: any) => Boolean(entry));
  return links.length > 0 ? links : undefined;
};

const AIAssistant: React.FC<AIAssistantProps> = ({ apiKeyReady, tools, toolExecutor, context, onUserTurnStart, prefill, surface = 'embedded', projectLabel, projectId = 'embedded-shared', projectPath, resolveProjectPath, projectFolderExists, onOpenProjectChat,onOpenWorkspace, onOpenPopup, onClose, agentControl, onConversationContextChange }) => {
  const [conversationStore, setConversationStore] = useState<AssistantConversationStore>(() => {
    const loaded = loadAssistantConversationStore(localStorage);
    const ensured = ensureAssistantProject(loaded, projectId, projectLabel || 'Untitled project');
    saveAssistantConversationStore(localStorage, ensured);
    return ensured;
  });
  const projectChats = conversationStore.projects[projectId];
  const activeThread = projectChats?.threads.find((thread) => thread.id === projectChats.activeThreadId) || projectChats?.threads[0];
  const activeThreadId = activeThread?.id || '';
  const assistantContextId = `${projectId}::${activeThreadId}`;
  const messages = activeThread?.messages || [];
  const input = activeThread?.draft || '';
  const mode: AssistantMode = activeThread?.mode || 'chat';
  const [localAgents, setLocalAgents] = useState<LocalAgentInfo[]>([]);
  const [localLlm, setLocalLlm] = useState(() => getLocalLlmConfig());
  useEffect(() => onLocalLlmConfigChange(setLocalLlm), []);
  const [lastBackend, setLastBackend] = useState<AssistantBackendChoice | null>(() => loadLastAssistantBackend(typeof localStorage === 'undefined' ? null : localStorage));
  const [reportedModels, setReportedModels] = useState<ReportedAgentModels>(() => loadReportedAgentModels(typeof localStorage === 'undefined' ? null : localStorage));
  // `apiKeyReady` is true when any provider key is saved (fal, Replicate, ...). Gemini itself needs
  // its own key, or the AI Studio host that supplies one.
  const geminiKeyReady = apiKeyReady && Boolean(
    process.env.API_KEY
    || (typeof localStorage !== 'undefined' && localStorage.getItem('gemini_api_key'))
    || (typeof window !== 'undefined' && (window as any).aistudio),
  );
  const providerOptions = useMemo(
    () => listAssistantProviders({ geminiReady: geminiKeyReady, localReady: isLocalLlmReady(localLlm), localModel: localLlm.model, agents: localAgents }),
    [geminiKeyReady, localLlm, localAgents],
  );
  // A conversation the user has not set up yet starts on a provider that can run.
  const backend = resolveAssistantBackend(activeThread, lastBackend, providerOptions, localAgents);
  const agentChoice: AgentChoice = backend.provider;
  const modelChoice = backend.model;
  const isAgentBackend = isAssistantAgentProvider(agentChoice);
  const modelOptions = listAssistantModels(agentChoice, { localModel: localLlm.model, reported: reportedModels });
  const [threadSearch, setThreadSearch] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  // Reload when something else writes the store (a project save moving chats, another panel),
  // so this panel's next write cannot undo it.
  const storeOriginRef = useRef(`assistant-${Math.random().toString(36).slice(2, 10)}`);
  useEffect(() => {
    const onStoreChanged = (event: Event) => {
      if ((event as CustomEvent<{ origin?: string }>).detail?.origin === storeOriginRef.current) return;
      // Deferred: the write may be announced while another panel is rendering.
      queueMicrotask(() => setConversationStore(loadAssistantConversationStore(localStorage)));
    };
    window.addEventListener(ASSISTANT_STORE_CHANGED_EVENT, onStoreChanged);
    return () => window.removeEventListener(ASSISTANT_STORE_CHANGED_EVENT, onStoreChanged);
  }, []);
  const commitStore = (updater: (current: AssistantConversationStore) => AssistantConversationStore) => {
    setConversationStore((current) => {
      const next = updater(current);
      saveAssistantConversationStore(localStorage, next, storeOriginRef.current);
      return next;
    });
  };
  const patchActiveThread = (patch: Partial<AssistantThread>) => {
    if (!activeThreadId) return;
    commitStore((current) => updateAssistantThread(current, projectId, activeThreadId, patch));
  };
  const setMessages = (value: ChatMessage[] | ((previous: ChatMessage[]) => ChatMessage[])) => {
    if (!activeThreadId) return;
    commitStore((current) => {
      const currentThread = current.projects[projectId]?.threads.find((thread) => thread.id === activeThreadId);
      const next = typeof value === 'function' ? value(currentThread?.messages || []) : value;
      return updateAssistantThread(current, projectId, activeThreadId, { messages: next.slice(-200) });
    });
  };
  const setInput = (value: string | ((previous: string) => string)) => {
    if (!activeThreadId) return;
    commitStore((current) => {
      const currentDraft = current.projects[projectId]?.threads.find((thread) => thread.id === activeThreadId)?.draft || '';
      return updateAssistantThread(current, projectId, activeThreadId, { draft: typeof value === 'function' ? value(currentDraft) : value });
    });
  };
  const setMode = (value: AssistantMode) => patchActiveThread({ mode: value === 'search' || value === 'thinking' ? value : 'chat' });
  const chooseBackend = (choice: AssistantBackendChoice) => {
    patchActiveThread({ provider: choice.provider, providerChosen: true, model: choice.model });
    setLastBackend(choice);
    saveLastAssistantBackend(typeof localStorage === 'undefined' ? null : localStorage, choice);
  };

  useEffect(() => {
    commitStore((current) => ensureAssistantProject(current, projectId, projectLabel || 'Untitled project', projectPath));
    setImageFile(null);
  }, [projectId, projectLabel, projectPath]);
  useEffect(() => {
    if (!activeThreadId) return;
    onConversationContextChange?.({ projectId, threadId: activeThreadId, contextId: assistantContextId, title: activeThread?.title || 'Conversation' });
  }, [activeThread?.title, activeThreadId, assistantContextId, onConversationContextChange, projectId]);
  useEffect(() => {
    if (prefill?.text) setInput(prefill.text);
  }, [prefill?.nonce, prefill?.text]);
  const [localBusy, setIsLoading] = useState(false);
  // A turn of the built-in assistant goes on apart from this panel; the panel only shows where it stands.
  const [, setTurnTick] = useState(0);
  useEffect(() => subscribeAssistantTurns(() => setTurnTick((tick) => tick + 1)), []);
  const turn = assistantTurn(assistantContextId);
  const isLoading = localBusy || Boolean(turn);
  const [pendingPermission, setPendingPermission] = useState<Extract<LocalAgentEvent, { type: 'permission' }> | null>(null);
  const [agentActivity, setAgentActivity] = useState<string | null>(null);
  const streamingIdRef = useRef<string | null>(null);
  // True while this panel is the one waiting on an agent turn it started.
  const agentTurnOwnedRef = useRef(false);
  const toolLinesRef = useRef<Map<string, string>>(new Map());

  // The tools themselves are published to local agents by App (studio MCP server), whether or not this panel is open.
  useEffect(() => {
    if (!isLocalAgentsAvailable()) return;
    listLocalAgents().then(setLocalAgents);
  }, []);

  // Stream local-agent output into the chat as it arrives.
  useEffect(() => {
    if (!isLocalAgentsAvailable()) return;
    const appendToStream = (text: string) => {
      setMessages((prev) => {
        const id = streamingIdRef.current;
        const index = id ? prev.findIndex((m) => m.id === id) : -1;
        if (index < 0) {
          const message = buildMessage('model', text);
          streamingIdRef.current = message.id || null;
          return [...prev, message];
        }
        const next = [...prev];
        next[index] = { ...next[index], text: next[index].text + text };
        return next;
      });
    };
    const rewriteToolLine = (toolCallId: string, line: string) => {
      const previous = toolLinesRef.current.get(toolCallId);
      toolLinesRef.current.set(toolCallId, line);
      setMessages((prev) => {
        const id = streamingIdRef.current;
        const index = id ? prev.findIndex((m) => m.id === id) : -1;
        if (index < 0) return prev;
        const next = [...prev];
        const text = next[index].text;
        next[index] = { ...next[index], text: previous && text.includes(previous) ? text.replace(previous, line) : `${text}${text.endsWith('\n') || text.length === 0 ? '' : '\n'}${line}\n` };
        return next;
      });
    };
    // Put back a prompt that is still waiting: this panel may have just replaced the popup or the full page.
    setPendingPermission(isAssistantAgentProvider(agentChoice) ? getPendingLocalAgentPermission(agentChoice, assistantContextId) : null);
    return onLocalAgentEvent((event) => {
      if (event.type === 'models') {
        // What this login can actually use replaces the built-in list for that agent.
        setReportedModels((current) => {
          const next = { ...current, [event.agent]: event.models };
          saveReportedAgentModels(typeof localStorage === 'undefined' ? null : localStorage, next);
          return next;
        });
        return;
      }
      if (event.agent !== agentChoice) return;
      if (event.contextId && event.contextId !== assistantContextId) return;
      if (event.type === 'update') {
        const update = event.update as any;
        // A turn sent from here is written into its conversation by the recorder; the panel only shows it.
        const recorded = isAgentReplyRecorded(assistantContextId);
        if (update.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') { if (!recorded) appendToStream(update.content.text); }
        else if (update.sessionUpdate === 'agent_thought_chunk') setAgentActivity('Thinking…');
        else if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
          const status = update.status === 'completed' ? '✓' : update.status === 'failed' ? '✗' : '▸';
          const title = update.title || update.kind || 'tool';
          if (!recorded) rewriteToolLine(update.toolCallId, `${status} ${title}`);
          setAgentActivity(update.status === 'completed' || update.status === 'failed' ? null : `Running ${title}`);
        }
      } else if (event.type === 'permission') {
        setPendingPermission(event);
      } else if (event.type === 'session') {
        patchActiveThread({ agentSessionIds: { ...(activeThread?.agentSessionIds || {}), [event.agent]: event.sessionId } });
      } else if (event.type === 'turn') {
        if (event.phase === 'start') { streamingIdRef.current = null; toolLinesRef.current.clear(); setAgentActivity('Starting…'); }
        else { setAgentActivity(null); setIsLoading(false); streamingIdRef.current = null; setPendingPermission(null); }
        // The panel that sent the message reports the failure itself (once); only a panel that is
        // merely watching the turn shows it from the event.
        if (event.phase === 'error' && event.error && !agentTurnOwnedRef.current) appendToStream(`\n⚠️ ${describeAgentError(event.error, null)}`);
      } else if (event.type === 'exit') {
        setAgentActivity(null); setIsLoading(false); setPendingPermission(null);
        listLocalAgents().then(setLocalAgents);
      }
    });
  }, [agentChoice, assistantContextId]);

  const activeLocalAgent = isAgentBackend ? localAgents.find((a) => a.id === agentChoice) || null : null;
  const agentLabel = providerOptions.find((provider) => provider.id === agentChoice)?.label || activeLocalAgent?.label || agentChoice;

  const handleLocalAgentTurn = async (text: string, attached: AttachedDocument[] = []) => {
    if (!activeLocalAgent?.installed) {
      appendAssistantMessage(`${agentLabel} is not installed on this machine. ${activeLocalAgent?.loginHint || ''}`.trim());
      return;
    }
    setMessages((prev) => [...prev, buildMessage('user', text, attached.length ? { attachments: attached } : undefined)]);
    onUserTurnStart?.(text);
    setInput('');
    if (attached.length) patchActiveThread({ attachments: [] });
    setIsLoading(true);
    setAgentActivity('Starting…');
    const outgoing = composeMessageWithDocuments(text, attached);
    agentTurnOwnedRef.current = true;
    const cliTurn = beginLocalAgentTurn(assistantContextId, projectId);
    const recorder = recordAgentReply({ agent: agentChoice, projectId, threadId: activeThreadId, contextId: assistantContextId, storage: localStorage }, onLocalAgentEvent);
    try {
      await promptLocalAgent({ agent: agentChoice as LocalAgentId, text: context ? `${outgoing}\n\n<studio_context>\n${context}\n</studio_context>` : outgoing, contextId: assistantContextId, model: modelChoice || undefined });
    } catch (error) {
      recorder.say(`⚠️ ${describeAgentError(error, activeLocalAgent)}`);
    } finally {
      cliTurn.finish(recorder.lastReplyId());
      recorder.stop();
      agentTurnOwnedRef.current = false;
      setIsLoading(false);
      setAgentActivity(null);
    }
  };
  const pendingAttachments = activeThread?.attachments || [];
  const image = pendingAttachments.find((item) => item.dataUrl && item.type.startsWith('image/')) || null;
  const pendingDocuments = pendingAttachments.filter((item) => typeof item.text === 'string');
  const [attachNotice, setAttachNotice] = useState('');
  const [attachBusy, setAttachBusy] = useState(false);
  const [coachEnabled, setCoachEnabled] = useState(true);
  const [walkthroughStep, setWalkthroughStep] = useState(0);
  const [tipIndex, setTipIndex] = useState(0);
  const [behaviorMemory, setBehaviorMemory] = useState('');
  const [memoryDraft, setMemoryDraft] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const feedbackStats = useMemo(() => {
    const rated = messages.filter((msg) => msg.role === 'model' && (msg.rating === 'up' || msg.rating === 'down'));
    const up = rated.filter((msg) => msg.rating === 'up').length;
    const down = rated.filter((msg) => msg.rating === 'down').length;
    const longDown = rated.filter((msg) => msg.rating === 'down' && (msg.text || '').length > 240).length;
    return { up, down, longDown };
  }, [messages]);

  const feedbackHints = useMemo(() => {
    const hints: string[] = [];
    if (feedbackStats.down > feedbackStats.up) {
      hints.push('Recent user feedback indicates answers should be more direct and execution-focused.');
    }
    if (feedbackStats.longDown >= 2) {
      hints.push('Prefer shorter answers by default unless the user explicitly asks for detail.');
    }
    return hints.join(' ');
  }, [feedbackStats]);

  const systemInstruction = useMemo(() => {
    const parts = [ASSISTANT_SYSTEM_INSTRUCTION];
    parts.push(`Official API key pages:\n${API_SETUP_GUIDE}`);
    if (context) {
      parts.push(`Current context:\n${context}`);
    }
    if (behaviorMemory.trim()) {
      parts.push(`User behavior preferences:\n${behaviorMemory.trim()}`);
    }
    if (feedbackHints) {
      parts.push(`Feedback adaptation:\n${feedbackHints}`);
    }
    return parts.join('\n\n');
  }, [behaviorMemory, context, feedbackHints]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const storedCoach = window.localStorage.getItem(STORAGE_KEYS.coach);
    if (storedCoach !== null) {
      setCoachEnabled(storedCoach === 'true');
    }

    const storedStep = window.localStorage.getItem(STORAGE_KEYS.step);
    if (storedStep) {
      const parsed = Number(storedStep);
      if (Number.isFinite(parsed)) {
        setWalkthroughStep(Math.min(Math.max(parsed, 0), WALKTHROUGH_STEPS.length - 1));
      }
    }

    const storedTip = window.localStorage.getItem(STORAGE_KEYS.tip);
    if (storedTip) {
      const parsed = Number(storedTip);
      if (Number.isFinite(parsed)) {
        setTipIndex(parsed % COACH_TIPS.length);
      }
    }

    const storedMemory = window.localStorage.getItem(STORAGE_KEYS.memory);
    if (storedMemory) {
      setBehaviorMemory(storedMemory);
      setMemoryDraft(storedMemory);
    }

    const hasIntro = window.localStorage.getItem(STORAGE_KEYS.intro);
    if (!hasIntro) {
      setMessages((prev) => prev.length > 0
        ? prev
        : [buildMessage('model', 'Hi! I\'m your AI assistant. I can help you create images, generate videos, edit your timeline, and answer any questions. What would you like to make today?')]);
      window.localStorage.setItem(STORAGE_KEYS.intro, 'true');
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEYS.step, String(walkthroughStep));
  }, [walkthroughStep]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEYS.coach, String(coachEnabled));
  }, [coachEnabled]);

  useEffect(() => {
    // The guide panel and the message list occupy the same layout slot once a reply
    // arrives, which renders the two overlapping; collapse the guide out of the way
    // as soon as a conversation starts instead of fighting that layout.
    if (messages.length > 0 && coachEnabled) {
      setCoachEnabled(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEYS.tip, String(tipIndex));
  }, [tipIndex]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEYS.memory, behaviorMemory);
  }, [behaviorMemory]);

  useEffect(() => {
    const scroller = messagesScrollRef.current;
    if (!scroller) return;
    const requested = activeThread?.scrollTop || 0;
    scroller.scrollTo({ top: requested > 0 ? requested : scroller.scrollHeight, behavior: 'auto' });
  }, [activeThreadId]);

  useEffect(() => {
    const scroller = messagesScrollRef.current;
    if (scroller) scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
  }, [messages.length, isLoading]);

  const appendAssistantMessage = (text: string, extras?: Partial<ChatMessage>) => {
    setMessages((prev) => [...prev, buildMessage('model', text, extras)]);
  };

  const runQuickAction = async (action: AssistantAction) => {
    if (action.prompt) {
      setInput(action.prompt);
      return;
    }
    if (!action.tool) {
      appendAssistantMessage('Action not available.');
      return;
    }
    const tool = toolExecutor[action.tool];
    if (!tool) {
      appendAssistantMessage('That action is not available in this view.');
      return;
    }
    try {
      const result = await tool(action.args || {}, { assistantProjectId: projectId, threadId: activeThreadId, contextId: assistantContextId });
      if (result?.message) {
        const links = Array.isArray(result.links)
          ? result.links
            .map((entry: any) => {
              const uri = typeof entry?.uri === 'string' ? entry.uri : null;
              if (!uri) return null;
              return {
                uri,
                title: typeof entry?.title === 'string' ? entry.title : uri,
              };
            })
            .filter(Boolean) as Array<{ uri: string; title: string }>
          : undefined;
        appendAssistantMessage(result.message, links && links.length > 0 ? { grounding: links } : undefined);
      } else if (result?.reason) {
        appendAssistantMessage(result.reason);
      } else {
        appendAssistantMessage('Done.');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Action failed.';
      appendAssistantMessage(errorMessage);
    }
  };

  const handleWalkthroughBack = () => {
    setWalkthroughStep((prev) => Math.max(prev - 1, 0));
  };

  const handleWalkthroughNext = () => {
    setWalkthroughStep((prev) => Math.min(prev + 1, WALKTHROUGH_STEPS.length - 1));
  };

  const handleWalkthroughReset = () => {
    setWalkthroughStep(0);
  };

  const cycleTip = () => {
    setTipIndex((prev) => (prev + 1) % COACH_TIPS.length);
  };

  const handleSaveMemory = () => {
    const next = memoryDraft.trim();
    setBehaviorMemory(next);
    appendAssistantMessage(next ? 'Saved behavior preferences. I will adapt future responses.' : 'Cleared behavior preferences.');
  };

  const handleRateMessage = (messageId: string | undefined, rating: 'up' | 'down') => {
    if (!messageId) return;
    setMessages((prev) =>
      prev.map((message) =>
        message.id === messageId
          ? { ...message, rating }
          : message
      )
    );
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    // One turn at a time: Enter while the assistant works does nothing (audit F-0116). The typed text stays.
    if (isLoading) return;
    if (!input.trim() && !image && pendingDocuments.length === 0) return;

    const userMessageText = input.trim();
    noteUserMessage();
    const attached: AttachedDocument[] = pendingDocuments.map((item) => ({ name: item.name, text: item.text || '', ...(item.clipped ? { clipped: true } : {}) }));
    const rememberPrefix = '/remember ';
    if (userMessageText.toLowerCase().startsWith(rememberPrefix)) {
      const remembered = userMessageText.slice(rememberPrefix.length).trim();
      if (!remembered) {
        appendAssistantMessage('Nothing to remember. Use: /remember <preference>');
      } else {
        const combined = [behaviorMemory.trim(), remembered].filter(Boolean).join('\n');
        setBehaviorMemory(combined);
        setMemoryDraft(combined);
        appendAssistantMessage('Preference stored. I will follow it in this and future chats.');
      }
      setInput('');
      return;
    }
    if (userMessageText.toLowerCase() === '/clear-memory') {
      setBehaviorMemory('');
      setMemoryDraft('');
      setInput('');
      appendAssistantMessage('Behavior memory cleared.');
      return;
    }
    if (userMessageText.toLowerCase() === '/clear-chat') {
      setMessages([]);
      setInput('');
      return;
    }

    if (isAgentBackend && image) {
      notify(`${agentLabel} cannot take pictures from this panel. Remove the picture, or choose Gemini or the local model.`);
      return;
    }

    if (isAgentBackend) {
      await handleLocalAgentTurn(userMessageText, attached);
      return;
    }

    if (agentChoice === 'local' && !isLocalLlmReady(localLlm)) {
      notify('No local model is set up. Choose one in Local AI, or pick another provider.');
      return;
    }
    if (agentChoice === 'gemini' && !apiKeyReady) {
      notify('Please select an API key first.');
      return;
    }

    const newHistory: ChatMessage[] = [...messages, buildMessage('user', userMessageText, attached.length ? { attachments: attached } : undefined)];
    onUserTurnStart?.(userMessageText);
    setMessages(newHistory);
    setInput('');
    setIsLoading(true);

    try {
      const base64 = image ? (imageFile ? await fileToBase64(imageFile) : String(image.dataUrl || '').split(',')[1] || '') : '';
      // The local model gets the picture in its own chat, with the history and the tools; nothing goes to another service (audit F-0112).
      const images = image && agentChoice === 'local' ? [{ mimeType: image.type, data: base64 }] : undefined;
      if (image && !images) {
        const responseText = await analyzeImage(userMessageText || 'Analyze this image.', { base64, mimeType: image.type });
        setMessages((prev) => [...prev, buildMessage('model', responseText)]);
        patchActiveThread({ attachments: [] });
        setImageFile(null);
      } else {
        if (attached.length || image) patchActiveThread({ attachments: [] });
        if (image) setImageFile(null);
        await runAssistantTurn({
          storage: localStorage,
          projectId,
          threadId: activeThreadId,
          contextId: assistantContextId,
          label: projectLabel || 'this project',
          history: newHistory,
          tell: (text) => notify(text),
          ask: async (history) => {
            const response = await runChat(history, mode, tools, systemInstruction, { backend: agentChoice === 'local' ? 'local' : 'gemini', model: modelChoice || undefined, images });
            return { text: response.text, calls: response.functionCalls?.map((call) => ({ id: call.id, name: call.name || '', args: call.args })), callParts: extractFunctionCallParts(response), grounding: extractGrounding(response) };
          },
        });
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      setMessages((prev) => [...prev, buildMessage('model', `Error: ${errorMessage}`)]);
    } finally {
      setIsLoading(false);
      setAgentActivity(null);
    }
  };

  const handleUploadClick = () => fileInputRef.current?.click();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    setAttachNotice('');
    const imageFileChosen = files.find((file) => attachmentKind(file) === 'image');
    if (imageFileChosen) {
      // One image at a time, as before: it replaces whatever was attached.
      setImageFile(imageFileChosen);
      const reader = new FileReader();
      reader.onload = () => {
        // The chat is kept in the app's storage, which a camera photo would fill (audit F-0114).
        void smallAttachment(typeof reader.result === 'string' ? reader.result : undefined).then((dataUrl) => {
          const attachment: AssistantAttachment = { id: `attachment-${Date.now()}`, name: imageFileChosen.name, type: imageFileChosen.type, size: imageFileChosen.size, dataUrl };
          patchActiveThread({ attachments: [attachment] });
        });
      };
      reader.readAsDataURL(imageFileChosen);
      if (files.length > 1) setAttachNotice('An image is sent on its own, so the other files were not attached.');
      return;
    }
    setAttachBusy(true);
    const problems: string[] = [];
    const added: AssistantAttachment[] = [];
    try {
      for (const file of files) {
        const kind = attachmentKind(file);
        if (kind === 'unsupported') { problems.push(`${file.name}: this file type cannot be read.`); continue; }
        try {
          const raw = kind === 'text'
            ? await file.text()
            : await (await import('../services/documentParsingService')).parseScriptDocument(file);
          const { text, clipped } = clipDocumentText(raw);
          if (!text) { problems.push(`${file.name}: no text was found in it.`); continue; }
          added.push({ id: `attachment-${Date.now()}-${added.length}`, name: file.name, type: file.type || 'text/plain', size: file.size, text, ...(clipped ? { clipped: true } : {}) });
          if (clipped) problems.push(`${file.name} is long, so only the first part will be sent.`);
        } catch (error) {
          problems.push(`${file.name}: ${error instanceof Error ? error.message : 'could not be read.'}`);
        }
      }
      if (added.length > 0) {
        const combined = [...pendingDocuments.filter((item) => !added.some((entry) => entry.name === item.name)), ...added];
        if (combined.length > MAX_ATTACHED_DOCUMENTS) problems.push(`Only ${MAX_ATTACHED_DOCUMENTS} files can be attached to one message.`);
        setImageFile(null);
        patchActiveThread({ attachments: combined.slice(0, MAX_ATTACHED_DOCUMENTS) });
      }
    } finally {
      setAttachBusy(false);
      setAttachNotice(problems.join(' '));
    }
  };

  const visibleThreads = (projectChats?.threads || []).filter((thread) => !thread.archived && (
    thread.id === activeThreadId || !threadSearch.trim() || thread.title.toLowerCase().includes(threadSearch.trim().toLowerCase())
  ));
  const handleNewThread = () => commitStore((current) => createAssistantThread(current, projectId));
  const handleSelectThread = (threadId: string) => { setImageFile(null); commitStore((current) => setActiveAssistantThread(current, projectId, threadId)); };
  // The sidebar of the full Assistant page: every project's conversations, the open project first.
  const showSidebar = surface === 'workspace';
  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
  const projectGroups = useMemo(
    () => (showSidebar ? groupAssistantThreads(conversationStore, projectId, threadSearch, resolveProjectPath) : []),
    [showSidebar, conversationStore, projectId, threadSearch, resolveProjectPath],
  );
  const handleOpenGroupThread = async (group: { id: string; label: string; path?: string; current: boolean; openable: boolean }, thread: AssistantThread) => {
    if (group.current) { handleSelectThread(thread.id); return; }
    if (!group.openable || !group.path || !onOpenProjectChat) return;
    const opened = await onOpenProjectChat({ projectId: group.id, path: group.path, label: group.label, threadTitle: thread.title });
    // Select the conversation only once its project is open, so a declined switch changes nothing.
    if (opened) commitStore((current) => setActiveAssistantThread(current, group.id, thread.id));
  };

  const handleDeleteThread = async (group: { id: string; label: string }, thread: AssistantThread) => {
    if (!(await confirmAction(`Delete the chat “${thread.title}” from “${group.label}”?\n\nThis cannot be undone.`, { confirmLabel: 'Delete chat', danger: true }))) return;
    commitStore((current) => deleteAssistantThread(current, group.id, thread.id, projectId));
  };
  // One click for what would otherwise be many: remove the chats of projects that can no longer
  // be opened, either because they never had a folder or because the folder is gone.
  const [cleaningChats, setCleaningChats] = useState(false);
  const handleCleanUpChats = async () => {
    if (cleaningChats) return;
    setCleaningChats(true);
    try {
      const gone: Array<{ id: string; label: string; chats: number; why: string }> = [];
      for (const candidate of listAssistantCleanupCandidates(conversationStore, projectId, resolveProjectPath)) {
        if (!candidate.path) gone.push({ ...candidate, why: 'never saved' });
        else if (projectFolderExists) {
          // If the folder cannot be checked, keep the chats: only a definite "not there" removes them.
          let exists = true;
          try { exists = await projectFolderExists(candidate.path); } catch { exists = true; }
          if (!exists) gone.push({ ...candidate, why: 'folder not found' });
        }
      }
      if (gone.length === 0) { notify('Nothing to clean up: every other project in the chat list can still be opened.', { tone: 'info' }); return; }
      const lines = gone.map((entry) => `• ${entry.label} (${entry.why}) — ${entry.chats} chat${entry.chats === 1 ? '' : 's'}`).join('\n');
      if (!(await confirmAction(`Delete the chats of ${gone.length} project${gone.length === 1 ? '' : 's'} that can no longer be opened?\n\n${lines}\n\nOnly chats are deleted. This cannot be undone.`, { confirmLabel: 'Delete chats', danger: true }))) return;
      commitStore((current) => deleteAssistantProjects(current, gone.map((entry) => entry.id), projectId));
    } finally {
      setCleaningChats(false);
    }
  };
  const handleDeleteProjectChats = async (group: { id: string; label: string; current: boolean; threads: AssistantThread[] }) => {
    const what = group.current ? 'every chat of the open project' : 'this project and all its chats from the chat list';
    if (!(await confirmAction(`Delete ${what} (“${group.label}”)?\n\nOnly the chats are deleted, not the project or its files. This cannot be undone.`, { confirmLabel: 'Delete chats', danger: true }))) return;
    commitStore((current) => deleteAssistantProject(current, group.id, projectId));
  };
  const handleDeleteActiveThread = () => {
    if (activeThread) void handleDeleteThread({ id: projectId, label: projectLabel || 'this project' }, activeThread);
  };

  const handleRenameThread = async () => {
    if (!activeThread) return;
    const threadId = activeThread.id;
    const title = (await promptText('New name for this conversation:', { title: 'Rename conversation', defaultValue: activeThread.title, confirmLabel: 'Rename' }))?.trim();
    // The answer may arrive after the user switched conversations; rename the one that was asked about.
    if (title) commitStore((current) => updateAssistantThread(current, projectId, threadId, { title }));
  };
  const handleArchiveThread = async () => {
    if (!activeThread || !(await confirmAction(`Archive “${activeThread.title}”?`, { confirmLabel: 'Archive' }))) return;
    commitStore((current) => archiveAssistantThread(current, projectId, activeThread.id));
  };
  const handleExportThread = () => {
    if (!activeThread) return;
    const blob = new Blob([exportAssistantThread(activeThread)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = `${activeThread.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'assistant-chat'}.json`; link.click();
    URL.revokeObjectURL(url);
  };
  const handleImportLegacy = async () => {
    if (!conversationStore.legacyMessages.length && !conversationStore.legacyDraft) return;
    if (!(await confirmAction('Import the legacy shared chat into this project as a new conversation? The original legacy history will remain unchanged.', { confirmLabel: 'Import' }))) return;
    commitStore((current) => importLegacyAssistantThread(current, projectId));
  };

  const scrollSaveTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (scrollSaveTimerRef.current !== null) window.clearTimeout(scrollSaveTimerRef.current);
  }, []);
  const handleMessagesScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const nextTop = event.currentTarget.scrollTop;
    if (scrollSaveTimerRef.current !== null) window.clearTimeout(scrollSaveTimerRef.current);
    scrollSaveTimerRef.current = window.setTimeout(() => {
      scrollSaveTimerRef.current = null;
      patchActiveThread({ scrollTop: nextTop });
    }, 180);
  };

  return (
    <div className={`assistant-surface assistant-surface--${surface} w-full h-full flex overflow-hidden`} data-assistant-surface={surface}>
      {showSidebar && (
        <aside className="assistant-sidebar" aria-label="Conversations by project">
          <div className="assistant-sidebar__head">
            <button type="button" className="assistant-sidebar__new" onClick={handleNewThread}>+ New chat</button>
            <button
              type="button"
              className="assistant-sidebar__cleanup"
              onClick={() => { void handleCleanUpChats(); }}
              disabled={cleaningChats}
              title="Delete the chats of projects that were never saved or whose folder no longer exists"
            >
              {cleaningChats ? 'Checking…' : 'Clean up missing projects'}
            </button>
            <input value={threadSearch} onChange={(event) => setThreadSearch(event.target.value)} placeholder="Search chats" aria-label="Search chats in all projects" />
          </div>
          <div className="assistant-sidebar__list custom-scrollbar">
            {projectGroups.map((group) => {
              const collapsed = collapsedProjects[group.id] ?? false;
              return (
                <section key={group.id} className="assistant-sidebar__group">
                  <div className="assistant-sidebar__row">
                  <button
                    type="button"
                    className="assistant-sidebar__project"
                    aria-expanded={!collapsed}
                    onClick={() => setCollapsedProjects((current) => ({ ...current, [group.id]: !collapsed }))}
                    title={group.current ? 'The open project' : group.path || 'This project was never saved to a folder'}
                  >
                    <span className="assistant-sidebar__chevron" aria-hidden="true">{collapsed ? '›' : '⌄'}</span>
                    <span className="assistant-sidebar__project-name">
                      {group.label}
                      {group.detail && <span className="assistant-sidebar__project-detail">{group.detail}</span>}
                    </span>
                    {group.current && <span className="assistant-sidebar__badge">Open</span>}
                  </button>
                  <button
                    type="button"
                    className="assistant-sidebar__delete"
                    onClick={() => { void handleDeleteProjectChats(group); }}
                    aria-label={`Delete all chats of ${group.label}`}
                    title={group.current ? 'Delete all chats of this project' : 'Delete this project’s chats from the list'}
                  >
                    ×
                  </button>
                  </div>
                  {!collapsed && (
                    <ul role="list">
                      {group.threads.length === 0 && <li className="assistant-sidebar__empty">No chats match.</li>}
                      {group.threads.map((thread) => {
                        const selected = group.current && thread.id === activeThreadId;
                        return (
                          <li key={thread.id} className="assistant-sidebar__row">
                            <button
                              type="button"
                              className={`assistant-sidebar__thread ${selected ? 'assistant-sidebar__thread--active' : ''}`}
                              aria-current={selected ? 'true' : undefined}
                              disabled={!group.openable}
                              onClick={() => { void handleOpenGroupThread(group, thread); }}
                              title={group.openable ? (group.current ? thread.title : `Open ${group.label} to continue this chat`) : 'This chat belongs to a project that was never saved, so it cannot be opened.'}
                            >
                              {thread.title}
                            </button>
                            <button
                              type="button"
                              className="assistant-sidebar__delete"
                              onClick={() => { void handleDeleteThread(group, thread); }}
                              aria-label={`Delete chat ${thread.title}`}
                              title="Delete this chat"
                            >
                              ×
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </aside>
      )}
      <div className="assistant-main flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">
      <header className="assistant-header flex items-center justify-between gap-3 p-4 border-b border-line flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <MagicWandIcon className="w-6 h-6 text-accent flex-shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xl font-bold leading-tight">AI Assistant</h2>
            {projectLabel && <p className="assistant-project-label truncate text-[11px] text-fg-muted">Project: {projectLabel} · {activeThread?.title || 'Conversation'}</p>}
          </div>
          <div className="assistant-backend">
            <label className="assistant-backend__field">
              <span>Provider</span>
              <select
                value={agentChoice}
                onChange={(event) => chooseBackend({ provider: event.target.value as AgentChoice, model: '' })}
                aria-label="AI provider"
                title={providerOptions.find((provider) => provider.id === agentChoice)?.hint}
              >
                {ASSISTANT_PROVIDER_GROUPS.map((group) => (
                  <optgroup key={group.id} label={group.label}>
                    {providerOptions.filter((provider) => provider.group === group.id).map((provider) => (
                      <option key={provider.id} value={provider.id} disabled={!provider.available && provider.id !== agentChoice} title={provider.hint}>
                        {provider.available ? provider.label : `${provider.label} — not set up`}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className="assistant-backend__field">
              <span>Model</span>
              <select value={modelOptions.some((model) => model.id === modelChoice) ? modelChoice : ''} onChange={(event) => chooseBackend({ provider: agentChoice, model: event.target.value })} aria-label="AI model" disabled={modelOptions.length < 2}>
                {modelOptions.map((model) => <option key={model.id || 'default'} value={model.id}>{model.label}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="assistant-header__actions flex flex-wrap items-center justify-end gap-2">
          {surface === 'popup' && onOpenWorkspace && <button type="button" onClick={onOpenWorkspace} className="assistant-header__button">Full view</button>}
          {surface === 'workspace' && onOpenPopup && <button type="button" onClick={onOpenPopup} className="assistant-header__button">Quick popup</button>}
          <button type="button" onClick={() => setMessages([])} className="assistant-header__button">Clear chat</button>
          {surface === 'popup' && onClose && <button type="button" onClick={onClose} className="assistant-header__button assistant-header__button--primary">Close</button>}
        </div>
      </header>

      <section className={`assistant-conversations assistant-conversations--${surface}`} aria-label="Assistant conversations">
        <div className={`assistant-conversations__row ${showSidebar ? 'assistant-conversations__row--actions' : ''}`}>
          {/* The full page lists and searches conversations in its sidebar instead. */}
          {!showSidebar && <input value={threadSearch} onChange={(event) => setThreadSearch(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" />}
          {!showSidebar && (
            <select value={activeThreadId} onChange={(event) => handleSelectThread(event.target.value)} aria-label="Current conversation">
              {visibleThreads.map((thread) => <option key={thread.id} value={thread.id}>{thread.title}</option>)}
            </select>
          )}
          <details className="assistant-more" onClick={(event) => { if ((event.target as HTMLElement).closest('.assistant-more__list button')) event.currentTarget.open = false; }}>

            <summary aria-label="Conversation actions" title="Conversation actions">···</summary>

            <div className="assistant-more__list">

              <button type="button" onClick={handleNewThread}>New chat</button>

              <button type="button" onClick={() => { void handleRenameThread(); }}>Rename</button>

              <button type="button" onClick={() => { void handleArchiveThread(); }}>Archive</button>

              <button type="button" onClick={handleDeleteActiveThread}>Delete</button>

              <button type="button" onClick={handleExportThread}>Export</button>

            </div>

          </details>
        </div>
        {(conversationStore.legacyMessages.length > 0 || Boolean(conversationStore.legacyDraft)) && (
          <details className="assistant-legacy">
            <summary>Legacy shared chat · {conversationStore.legacyMessages.length} messages</summary>
            <div className="assistant-legacy__body">
              <p>This history predates project-specific conversations. It has not been copied into this project.</p>
              {conversationStore.legacyDraft && <p>Saved draft: {conversationStore.legacyDraft.slice(0, 180)}</p>}
              <div className="assistant-legacy__preview">{conversationStore.legacyMessages.slice(-3).map((message) => <p key={message.id}>{message.role === 'user' ? 'You' : 'Assistant'}: {message.text.slice(0, 180)}</p>)}</div>
              <button type="button" onClick={() => { void handleImportLegacy(); }}>Import into this project</button>
            </div>
          </details>
        )}
      </section>

      {agentControl && <div className="assistant-agent-control">{agentControl}</div>}

      {coachEnabled ? (
        <div className="p-4 border-b border-line bg-panel/40 max-h-[42vh] overflow-y-auto">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-fg">Quick Start Guide</h3>
              <p className="text-[10px] text-fg-muted">Your AI assistant — ask anything or use the quick actions below.</p>
            </div>
            <button
              type="button"
              onClick={() => setCoachEnabled(false)}
              className="text-[10px] text-fg-muted hover:text-fg"
            >
              Hide Guide
            </button>
          </div>
          <div className="mt-3 text-[11px] text-fg-muted bg-panel border border-line rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Tip</span>
              <button
                type="button"
                onClick={cycleTip}
                className="text-[10px] text-accent hover:text-accent"
              >
                New tip
              </button>
            </div>
            <p>{COACH_TIPS[tipIndex]}</p>
          </div>
          <div className="mt-3 bg-panel border border-line rounded-lg p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wide text-fg-subtle">Walkthrough</span>
              <span className="text-[10px] text-fg-subtle">
                {walkthroughStep + 1}/{WALKTHROUGH_STEPS.length}
              </span>
            </div>
            <div className="mt-2 text-sm text-fg">{WALKTHROUGH_STEPS[walkthroughStep].title}</div>
            <p className="text-[11px] text-fg-muted mt-1">{WALKTHROUGH_STEPS[walkthroughStep].description}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleWalkthroughBack}
                className="text-[11px] bg-raised hover:bg-raised-2 text-fg px-2 py-1 rounded"
                disabled={walkthroughStep === 0}
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleWalkthroughNext}
                className="text-[11px] bg-action hover:brightness-110 text-white px-2 py-1 rounded"
                disabled={walkthroughStep >= WALKTHROUGH_STEPS.length - 1}
              >
                Next
              </button>
              {WALKTHROUGH_STEPS[walkthroughStep].action && (
                <button
                  type="button"
                  onClick={() => runQuickAction(WALKTHROUGH_STEPS[walkthroughStep].action!)}
                  className="text-[11px] bg-card hover:bg-raised text-fg px-2 py-1 rounded"
                >
                  {WALKTHROUGH_STEPS[walkthroughStep].action!.label}
                </button>
              )}
              <button
                type="button"
                onClick={handleWalkthroughReset}
                className="text-[11px] text-fg-muted hover:text-fg"
              >
                Restart
              </button>
            </div>
          </div>
          <div className="mt-3 bg-panel border border-line rounded-lg p-3">
            <div className="text-[10px] uppercase tracking-wide text-fg-subtle mb-2">Assistant Memory</div>
            <p className="text-[10px] text-fg-muted mb-2">Tell the assistant how to behave. Supports chat commands: <code>/remember ...</code> and <code>/clear-memory</code>.</p>
            <textarea
              value={memoryDraft}
              onChange={(event) => setMemoryDraft(event.target.value)}
              className="w-full bg-surface border border-line rounded-md p-2 text-[11px] text-fg resize-none"
              rows={3}
              placeholder="Example: Keep answers short. Always propose executable steps first."
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleSaveMemory}
                className="text-[11px] bg-action hover:brightness-110 text-white px-2 py-1 rounded"
              >
                Save Memory
              </button>
              <div className="text-[10px] text-fg-subtle">
                Feedback: {feedbackStats.up} helpful / {feedbackStats.down} needs work
              </div>
            </div>
          </div>
          <div className="mt-3">
            <div className="text-[10px] uppercase tracking-wide text-fg-subtle mb-2">Go to</div>
            <div className="flex flex-wrap gap-2">
              {QUICK_ACTIONS.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => runQuickAction(action)}
                  className="text-[11px] bg-card hover:bg-raised text-fg px-2 py-1 rounded"
                >
                  {action.label}
                </button>
              ))}
            </div>
            <div className="text-[10px] uppercase tracking-wide text-fg-subtle mt-3 mb-2">Ask AI</div>
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  onClick={() => runQuickAction(action)}
                  className="text-[11px] bg-card hover:bg-raised text-fg px-2 py-1 rounded"
                >
                  {action.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="p-3 border-b border-line bg-panel/40 flex items-center justify-between">
          <span className="text-[11px] text-fg-muted">Guide is hidden.</span>
          <button
            type="button"
            onClick={() => setCoachEnabled(true)}
            className="min-h-[22px] text-[11px] text-accent hover:text-accent"
          >
            Enable
          </button>
        </div>
      )}

      <div ref={messagesScrollRef} className="assistant-messages flex-grow min-h-0 p-4 overflow-y-auto" aria-live="polite" onScroll={handleMessagesScroll}>
        {messages.map((msg, index) => {
          if (msg.role === 'tool') return null;
          const text = msg.role === 'model' && msg.toolCalls
            ? `Performing action: ${getToolCallName(msg.toolCalls[0]) || 'tool'}...`
            : msg.text;
          const isModelReply = msg.role === 'model' && !msg.toolCalls;
          return (
            <div key={msg.id || index} className={`mb-4 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}>
              <div className={`assistant-message inline-block p-3 rounded-lg max-w-[92%] ${msg.role === 'user' ? 'assistant-message--user bg-action text-white' : 'assistant-message--model bg-raised'}`}>
                {text && <p className="assistant-message__text whitespace-pre-wrap">{text}</p>}
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="assistant-message__files">
                    {msg.attachments.map((file, fileIndex) => <span key={`${file.name}-${fileIndex}`} className="assistant-message__file">{file.name}</span>)}
                  </div>
                )}
                {msg.grounding && msg.grounding.length > 0 && (
                  <div className="mt-2 border-t border-line-strong pt-2">
                    <p className="text-xs text-fg-muted mb-1">Sources:</p>
                    {msg.grounding.map((g, i) => (
                      <a href={g.uri} target="_blank" rel="noopener noreferrer" key={i} className="text-xs text-accent block hover:underline truncate">
                        {g.title || g.uri}
                      </a>
                    ))}
                  </div>
                )}
                {isModelReply && (
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRateMessage(msg.id, 'up')}
                      className={`text-[10px] px-2 py-0.5 min-h-[22px] rounded border ${msg.rating === 'up' ? 'bg-success-fill border-success text-white' : 'border-line-strong text-fg-muted hover:border-line-strong'}`}
                    >
                      Helpful
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRateMessage(msg.id, 'down')}
                      className={`text-[10px] px-2 py-0.5 min-h-[22px] rounded border ${msg.rating === 'down' ? 'bg-danger-fill border-danger text-white' : 'border-line-strong text-fg-muted hover:border-line-strong'}`}
                    >
                      Improve
                    </button>
                    {msg.id && canUndoTurn(msg.id) && (
                      <button type="button" data-testid="assistant-undo-turn" className="text-[10px] px-2 py-0.5 min-h-[22px] rounded border border-line-strong text-fg-muted" title="Puts back what this turn changed. Changes made afterwards stay."
                        onClick={() => { void undoAssistantTurn(msg.id!).then((done) => notify(done.ok ? 'The changes of this turn were undone.' : done.message || 'This turn could not be undone.')); }}>
                        Undo this turn
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {pendingPermission && (
          <div className="pk-card pk-card--accent mb-3">
            <div className="pk-card__head"><span className="pk-card__title">{agentLabel} asks for permission</span></div>
            <p className="pk-body">{pendingPermission.toolCall?.title || pendingPermission.toolCall?.kind || 'Run a tool'}</p>
            <div className="pk-actions">
              {pendingPermission.options.map((option) => (
                <button key={option.optionId} type="button" className={`edit-text-btn ${option.kind.startsWith('allow') ? 'edit-text-btn--primary' : 'edit-text-btn--outline'}`} onClick={() => { void answerLocalAgentPermission(pendingPermission.agent, pendingPermission.requestId, option.optionId, assistantContextId); setPendingPermission(null); }}>
                  {option.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {isLoading && (
          <div className="text-center text-fg-muted flex items-center justify-center gap-2">
            <span>{turn?.waiting ? 'Paused until you open this project again.' : turn?.stop ? 'Stopping after this step…' : agentActivity || `${agentLabel} is thinking…`}</span>
            <button type="button" className="edit-text-btn" data-testid="assistant-stop" onClick={() => { if (isAgentBackend) void cancelLocalAgent(agentChoice as LocalAgentId, assistantContextId); else stopAssistantTurn(assistantContextId); }}>Stop</button>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="assistant-composer p-4 border-t border-line flex-shrink-0">
        <div className="flex items-center justify-center gap-2 mb-2">
          {(['chat', 'search', 'thinking'] as AssistantMode[]).map((m) => (
            <button type="button" key={m} onClick={() => setMode(m)} className={`px-3 py-1 min-h-[22px] text-xs rounded-full ${mode === m ? 'bg-action text-white' : 'bg-raised hover:bg-raised-2'}`}>
              {m === 'chat' ? 'Chat' : m === 'search' ? 'Search' : m === 'thinking' ? 'Deep Think' : m}
            </button>
          ))}
        </div>
        {image && (
          <div className="relative w-24 h-24 mb-2">
            <img src={image.dataUrl} alt={image.name || 'upload preview'} className="w-full h-full object-cover rounded" />
            <button type="button" onClick={() => { patchActiveThread({ attachments: [] }); setImageFile(null); }} className="absolute -top-1 -right-1 bg-danger text-white rounded-full w-5 h-5 text-xs" aria-label="Remove attachment">&times;</button>
          </div>
        )}
        {(pendingDocuments.length > 0 || attachBusy) && (
          <div className="assistant-attachments">
            {pendingDocuments.map((item) => (
              <span key={item.id} className="assistant-attachment" title={item.clipped ? 'Only the first part of this file will be sent.' : item.name}>
                <span className="assistant-attachment__name">{item.name}</span>
                <span className="assistant-attachment__size">{formatFileSize(item.size)}{item.clipped ? ' · first part' : ''}</span>
                <button type="button" onClick={() => patchActiveThread({ attachments: pendingAttachments.filter((entry) => entry.id !== item.id) })} aria-label={`Remove ${item.name}`}>&times;</button>
              </span>
            ))}
            {attachBusy && <span className="assistant-attachment assistant-attachment--busy">Reading file…</span>}
          </div>
        )}
        {attachNotice && <p className="assistant-attach-notice" role="status">{attachNotice}</p>}
        <div className="flex items-center gap-2">
          <input type="file" ref={fileInputRef} onChange={(event) => { void handleFileChange(event); }} className="hidden" accept={ASSISTANT_ATTACHMENT_ACCEPT} multiple />
          <button type="button" onClick={handleUploadClick} className="p-2 bg-raised rounded-lg hover:bg-raised-2" aria-label="Attach a file" title="Attach an image or a document (PDF, Word, Markdown, text, spreadsheet)">
            <UploadIcon className="w-5 h-5" />
          </button>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Ask anything — e.g. 'Make me a cinematic image of a sunset'"
            className="flex-grow bg-panel border border-line-strong rounded-lg p-2 focus:ring-2 focus:ring-accent resize-none"
            rows={2}
            aria-label="Assistant message"
          />
          <button onClick={() => handleSubmit()} disabled={isLoading} className="bg-action hover:brightness-110 text-white font-bold py-2 px-4 rounded-lg disabled:bg-raised-2 self-stretch">
            Send
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};

export default AIAssistant;
