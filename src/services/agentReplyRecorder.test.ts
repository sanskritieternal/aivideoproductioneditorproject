import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isAgentReplyRecorded, recordAgentReply } from './agentReplyRecorder.ts';
import { ensureAssistantProject, loadAssistantConversationStore, saveAssistantConversationStore } from './assistantConversations.ts';

test('a reply is written into its own conversation while another one is open (audit F-0015)', () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } };
  const store = ensureAssistantProject(loadAssistantConversationStore(storage), 'p', 'Film');
  const threadId = store.projects.p.activeThreadId;
  saveAssistantConversationStore(storage, store);
  let send: (event: any) => void = () => undefined;
  const recorder = recordAgentReply({ agent: 'claude-code', projectId: 'p', threadId, contextId: `p::${threadId}`, storage }, (listener) => { send = listener; return () => { send = () => undefined; }; });
  assert.equal(isAgentReplyRecorded(`p::${threadId}`), true);
  const update = (value: object, contextId = `p::${threadId}`) => send({ type: 'update', agent: 'claude-code', contextId, sessionId: 's', update: value });
  update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Hello ' } });
  update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'there' } });
  update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'other chat' } }, 'p::other');
  update({ sessionUpdate: 'tool_call', toolCallId: '1', title: 'Read' });
  update({ sessionUpdate: 'tool_call_update', toolCallId: '1', title: 'Read', status: 'completed' });
  recorder.say('done');
  recorder.stop();
  const messages = loadAssistantConversationStore(storage).projects.p.threads[0].messages.map((message) => message.text);
  assert.deepEqual(messages, ['Hello there\n✓ Read\n', 'done']);
  assert.equal(isAgentReplyRecorded(`p::${threadId}`), false);
  assert.match(readFileSync(new URL('../components/AIAssistant.tsx', import.meta.url), 'utf8'), /recordAgentReply\(\{/);
});
