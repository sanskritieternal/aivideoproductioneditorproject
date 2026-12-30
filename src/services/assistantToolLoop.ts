// The Gemini and local chat's tool loop: it stops when asked, it ends after a set number of rounds, and every call and
// result is handed on as it happens, so a later failure never hides what was already done (audit F-0113).
import type { ChatMessage } from '../types';

export const MAX_TOOL_ROUNDS = 25;

export type ToolCall = { id?: string; name: string; args?: unknown };
export type ToolAnswer = { text: string; calls?: ToolCall[]; callParts?: unknown[]; grounding?: ChatMessage['grounding'] };

export async function runToolLoop(options: {
  history: ChatMessage[];
  ask: (history: ChatMessage[]) => Promise<ToolAnswer>;
  execute: (call: ToolCall) => Promise<unknown>;
  message: (role: ChatMessage['role'], text: string, extras?: Partial<ChatMessage>) => ChatMessage;
  emit: (message: ChatMessage) => void;
  stopped: () => boolean;
  maxRounds?: number;
}): Promise<void> {
  const { ask, execute, message, emit, stopped, maxRounds = MAX_TOOL_ROUNDS } = options;
  const history = [...options.history];
  const add = (entry: ChatMessage) => { history.push(entry); emit(entry); };
  for (let round = 0; ; round += 1) {
    if (stopped()) { add(message('model', 'Stopped.')); return; }
    if (round >= maxRounds) { add(message('model', `I stopped after ${maxRounds} steps. Say "continue" to go on.`)); return; }
    const answer = await ask(history);
    // A reply that arrives after Stop is not acted on.
    if (stopped()) { add(message('model', 'Stopped.')); return; }
    if (!answer.calls?.length) { add(message('model', answer.text, answer.grounding ? { grounding: answer.grounding } : undefined)); return; }
    add(message('model', '', { toolCalls: answer.callParts?.length ? answer.callParts : answer.calls }));
    const toolResponses = [];
    for (const call of answer.calls) {
      let result: unknown;
      // Every call gets an answer, also one that was not run: the next request is refused otherwise.
      if (stopped()) result = { success: false, message: 'Not run: the user pressed Stop.' };
      else {
        try { result = await execute(call); } catch (error) { result = { success: false, message: error instanceof Error ? error.message : String(error) }; }
      }
      toolResponses.push({ id: call.id, name: call.name, response: { result } });
    }
    add(message('tool', '', { toolResponses }));
  }
}
