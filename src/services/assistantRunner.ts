// The built-in assistant's turn, apart from its panel (audit WP-41 step 3): it goes on with the panel closed, waits
// while its project is not the one on screen, writes every step into its own conversation, and remembers what each tool
// changed so that the turn can be undone.
import type { ChatMessage } from '../types';
import { runToolLoop, type ToolAnswer, type ToolCall } from './assistantToolLoop.ts';
import { loadAssistantConversationStore, saveAssistantConversationStore, updateAssistantThread } from './assistantConversations.ts';
import { mergeProject, type ProjectParts } from './projectMerge.ts';

/** What the app offers a turn. Set on every render, so a turn never works on an old picture of the project. */
export type AssistantHost = {
  projectId: string;
  tools: Record<string, (args: any, meta?: any) => unknown>;
  parts: () => ProjectParts;
  replaceParts: (parts: ProjectParts, changed: string[]) => void;
};

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Turn = { stop: boolean; waiting: boolean };
export type AssistantTurnStep = { before: ProjectParts; after: ProjectParts };
type Step = AssistantTurnStep;

let host: AssistantHost | null = null;
export const setAssistantHost = (next: AssistantHost | null) => { host = next; };
export const getAssistantHost = (): AssistantHost | null => host;

const turns = new Map<string, Turn>();
/** What each finished turn changed, by the id of its last reply. Kept until the app closes. */
const undos = new Map<string, { projectId: string; steps: Step[] }>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
export const subscribeAssistantTurns = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const assistantTurn = (contextId: string): Turn | null => turns.get(contextId) || null;
export const stopAssistantTurn = (contextId: string) => { const turn = turns.get(contextId); if (turn) { turn.stop = true; changed(); } };

const newMessage = (role: ChatMessage['role'], text: string, extras?: Partial<ChatMessage>): ChatMessage =>
  ({ id: `${role}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`, role, text, createdAt: new Date().toISOString(), ...extras });

/** Spend is real whatever is undone, so the ledger is never put back. */
const copy = (parts: ProjectParts): ProjectParts => { const { usageLedger: _spent, ...rest } = parts; return JSON.parse(JSON.stringify(rest)); };

export const runAssistantTurn = async (options: {
  storage: Store;
  projectId: string;
  threadId: string;
  contextId: string;
  /** The project's name, for the messages. */
  label: string;
  history: ChatMessage[];
  ask: (history: ChatMessage[]) => Promise<ToolAnswer>;
  tell?: (text: string) => void;
  sleep?: (ms: number) => Promise<unknown>;
}): Promise<void> => {
  const { storage, threadId, contextId, label, history, ask, tell = () => {}, sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = options;
  if (turns.has(contextId)) return;
  const turn: Turn = { stop: false, waiting: false };
  turns.set(contextId, turn);
  changed();
  const steps: Step[] = [];
  let paused = false;
  let lastReply = '';
  /** A project that is saved for the first time gets a new id; the conversation moves with it. */
  const projectId = () => {
    const projects = loadAssistantConversationStore(storage).projects;
    return Object.keys(projects).find((id) => projects[id].threads.some((thread) => thread.id === threadId)) || options.projectId;
  };
  const emit = (message: ChatMessage) => {
    const store = loadAssistantConversationStore(storage);
    const id = projectId();
    const thread = store.projects[id]?.threads.find((entry) => entry.id === threadId);
    if (!thread) return;
    saveAssistantConversationStore(storage, updateAssistantThread(store, id, threadId, { messages: [...(thread.messages || []), message].slice(-200) }));
    if (message.role === 'model' && message.text) lastReply = message.id || '';
  };
  const execute = async (call: ToolCall) => {
    // Its tools act on the project on screen, so it waits for its own.
    while (!host || host.projectId !== projectId()) {
      if (turn.stop) return { success: false, message: 'Not run: the user pressed Stop.' };
      if (!turn.waiting) { turn.waiting = true; paused = true; changed(); tell(`The assistant is paused until you open ${label} again.`); }
      await sleep(700);
    }
    if (turn.waiting) { turn.waiting = false; changed(); }
    const now = host;
    const tool = now.tools[call.name];
    if (!tool) return { success: false, message: `Tool ${call.name} unavailable.` };
    const before = copy(now.parts());
    try {
      return await tool(call.args, { assistantProjectId: projectId(), threadId, contextId });
    } finally {
      // Let the screen take the change in before it is read back.
      await sleep(250);
      if (host && host.projectId === projectId()) {
        const after = copy(host.parts());
        if (JSON.stringify(after) !== JSON.stringify(before)) steps.push({ before, after });
      }
    }
  };
  try {
    await runToolLoop({ history, stopped: () => turn.stop, message: newMessage, emit, ask, execute });
  } catch (error) {
    emit(newMessage('model', `Error: ${error instanceof Error ? error.message : 'An unknown error occurred.'}`));
  } finally {
    if (steps.length && lastReply) undos.set(lastReply, { projectId: projectId(), steps });
    turns.delete(contextId);
    changed();
    if (paused || (host && host.projectId !== projectId())) tell(`The assistant has finished its work in ${label}.`);
  }
};

export const canUndoTurn = (messageId: string): boolean => undos.has(messageId);
/** Records steps from a local CLI agent turn (Claude Code, Codex, Gemini CLI) so "Undo this turn" works the same way (APP-1289). */
export const registerAssistantTurnUndo = (messageId: string | null | undefined, projectId: string, steps: Step[]): void => {
  if (!messageId || !steps.length) return;
  undos.set(messageId, { projectId, steps: [...steps] });
  changed();
};

/** Puts back what the turn changed, newest step first. What the person changed since stays. */
export const undoAssistantTurn = async (messageId: string): Promise<{ ok: boolean; message?: string }> => {
  const record = undos.get(messageId);
  if (!record) return { ok: false, message: 'This turn can no longer be undone.' };
  if (!host || host.projectId !== record.projectId) return { ok: false, message: 'Open the project of this conversation first.' };
  let now = copy(host.parts());
  const touched = new Set<string>();
  for (const step of [...record.steps].reverse()) {
    const merged = mergeProject(step.after, step.before, now);
    now = merged.parts;
    merged.changed.forEach((part) => touched.add(part));
  }
  host.replaceParts(now, [...touched]);
  undos.delete(messageId);
  changed();
  return { ok: true };
};
