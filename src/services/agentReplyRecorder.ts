// Writes the reply of a Claude Code, Codex or Gemini CLI turn into its own conversation as it arrives, whatever
// the assistant panel is showing, and also when the panel is closed (audit F-0015). The panel only displays it.

import type { ChatMessage } from '../types';
import type { LocalAgentEvent } from './localAgentsService';
import { loadAssistantConversationStore, saveAssistantConversationStore, updateAssistantThread } from './assistantConversations.ts';

const recording = new Set<string>();
export const isAgentReplyRecorded = (contextId: string): boolean => recording.has(contextId);

type Turn = { agent: string; projectId: string; threadId: string; contextId: string; storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> };

const newMessage = (text: string): ChatMessage => ({ id: `model-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`, role: 'model', text, createdAt: new Date().toISOString() });

export const recordAgentReply = (turn: Turn, subscribe: (listener: (event: LocalAgentEvent) => void) => () => void) => {
  const { agent, projectId, threadId, contextId, storage } = turn;
  let replyId: string | null = null;
  const toolLines = new Map<string, string>();
  const write = (change: (messages: ChatMessage[]) => ChatMessage[]) => {
    const store = loadAssistantConversationStore(storage);
    const thread = store.projects[projectId]?.threads.find((entry) => entry.id === threadId);
    if (!thread) return;
    saveAssistantConversationStore(storage, updateAssistantThread(store, projectId, threadId, { messages: change(thread.messages || []).slice(-200) }));
  };
  const edit = (change: (text: string) => string) => write((messages) => {
    const at = replyId ? messages.findIndex((message) => message.id === replyId) : -1;
    if (at < 0) {
      const message = newMessage(change(''));
      replyId = message.id ?? null;
      return [...messages, message];
    }
    return messages.map((message, i) => (i === at ? { ...message, text: change(message.text) } : message));
  });

  recording.add(contextId);
  const off = subscribe((event) => {
    if (event.type !== 'update' || event.agent !== agent || (event.contextId && event.contextId !== contextId)) return;
    const update = event.update as { sessionUpdate: string; content?: { type: string; text?: string }; toolCallId?: string; status?: string; title?: string; kind?: string };
    if (update.sessionUpdate === 'agent_message_chunk' && update.content?.type === 'text') {
      const chunk = update.content.text ?? '';
      edit((text) => text + chunk);
    } else if ((update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') && replyId) {
      // As on screen before: a tool line is shown once there is reply text to sit in.
      const status = update.status === 'completed' ? '✓' : update.status === 'failed' ? '✗' : '▸';
      const line = `${status} ${update.title || update.kind || 'tool'}`;
      const previous = toolLines.get(update.toolCallId ?? '');
      toolLines.set(update.toolCallId ?? '', line);
      edit((text) => (previous && text.includes(previous) ? text.replace(previous, line) : `${text}${text.endsWith('\n') || text.length === 0 ? '' : '\n'}${line}\n`));
    }
  });

  return {
    /** The id of the reply message created for this turn, if any text arrived. */
    lastReplyId: () => replyId,
    /** A message of the turn's own, such as why it failed. */
    say: (text: string) => write((messages) => [...messages, newMessage(text)]),
    stop: () => { off(); recording.delete(contextId); },
  };
};
