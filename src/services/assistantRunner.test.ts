import test from 'node:test';
import assert from 'node:assert/strict';
import { runAssistantTurn, setAssistantHost, stopAssistantTurn, assistantTurn, canUndoTurn, undoAssistantTurn } from './assistantRunner.ts';
import { createAssistantThread, createEmptyAssistantStore, ensureAssistantProject, loadAssistantConversationStore, saveAssistantConversationStore } from './assistantConversations.ts';

const makeStore = () => { const data = new Map<string, string>(); return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); } }; };
const setup = () => {
  const storage = makeStore();
  const store = createAssistantThread(ensureAssistantProject(createEmptyAssistantStore(), 'a', 'Film A'), 'a');
  saveAssistantConversationStore(storage, store);
  const threadId = store.projects.a.activeThreadId!;
  let project: any = { shotPrompts: [{ shotId: 's1', shot: 1, description: 'old' }] };
  const host = (projectId: string) => setAssistantHost({
    projectId,
    tools: { edit: () => { project = { shotPrompts: [{ ...project.shotPrompts[0], description: 'new' }, { shotId: 's2', shot: 2, description: 'added' }] }; return { success: true }; } },
    parts: () => project,
    replaceParts: (parts) => { project = { ...project, ...parts }; },
  });
  const messages = () => loadAssistantConversationStore(storage).projects.a.threads.find((t) => t.id === threadId)!.messages || [];
  const turn = (sleep: () => Promise<void>, said: string[]) => {
    let asked = 0;
    return runAssistantTurn({ storage, projectId: 'a', threadId, contextId: 'a::t', label: 'Film A', history: [], sleep, tell: (text) => said.push(text),
      ask: async () => (asked++ ? { text: 'Done.' } : { text: '', calls: [{ name: 'edit' }] }) });
  };
  return { host, messages, turn, project: () => project, change: (next: any) => { project = next; } };
};

test('a turn pauses while another project is on screen, finishes on its own one and says so', async () => {
  const t = setup();
  const said: string[] = [];
  t.host('b');
  let waits = 0;
  await t.turn(async () => { waits += 1; if (waits === 3) t.host('a'); }, said);
  assert.equal(t.project().shotPrompts[0].description, 'new');
  assert.match(said.join(' '), /paused/i);
  assert.equal(t.messages().at(-1)!.text, 'Done.');
  assert.equal(assistantTurn('a::t'), null);
});

test('Stop ends a paused turn without touching the other project', async () => {
  const t = setup();
  t.host('b');
  await t.turn(async () => { stopAssistantTurn('a::t'); }, []);
  assert.equal(t.project().shotPrompts.length, 1);
  assert.equal(t.messages().at(-1)!.text, 'Stopped.');
});

test('Undo reverses only what the turn changed and keeps later edits', async () => {
  const t = setup();
  t.host('a');
  await t.turn(async () => {}, []);
  const reply = t.messages().at(-1)!.id!;
  assert.equal(canUndoTurn(reply), true);
  t.change({ shotPrompts: [...t.project().shotPrompts, { shotId: 's3', shot: 3, description: 'mine' }] });
  assert.equal((await undoAssistantTurn(reply)).ok, true);
  assert.deepEqual(t.project().shotPrompts.map((s: any) => s.description), ['old', 'mine']);
  assert.equal(canUndoTurn(reply), false);
});
