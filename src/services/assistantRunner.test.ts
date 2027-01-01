import test from 'node:test';
import assert from 'node:assert/strict';
import { runAssistantTurn, setAssistantHost, stopAssistantTurn, assistantTurn, canUndoTurn, undoAssistantTurn, registerAssistantTurnUndo } from './assistantRunner.ts';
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

/** A turn with its own tools and model answers, on project "a" or wherever the screen is. */
const custom = (options: { tools: Record<string, () => unknown>; answers: Array<() => Promise<any> | any>; parts?: () => any; screen?: string }) => {
  const storage = makeStore();
  const store = createAssistantThread(ensureAssistantProject(createEmptyAssistantStore(), 'a', 'Film A'), 'a');
  saveAssistantConversationStore(storage, store);
  const threadId = store.projects.a.activeThreadId!;
  let replaced: any = null;
  const parts = options.parts || (() => ({ shotPrompts: [] }));
  setAssistantHost({ projectId: options.screen || 'a', tools: options.tools, parts, replaceParts: (next) => { replaced = next; } });
  let at = 0;
  const start = (contextId = 'a::x') => runAssistantTurn({ storage, projectId: 'a', threadId, contextId, label: 'Film A', history: [], sleep: async () => {},
    ask: async () => options.answers[Math.min(at++, options.answers.length - 1)]() });
  const messages = () => loadAssistantConversationStore(storage).projects.a.threads.find((t) => t.id === threadId)!.messages || [];
  return { start, messages, replaced: () => replaced, asked: () => at };
};

test('a failing tool, a missing tool and a failing model each leave a plain record and end the turn', async () => {
  const failing = custom({ tools: { boom: () => { throw new Error('disk full'); } }, answers: [() => ({ text: '', calls: [{ name: 'boom' }, { name: 'nothing' }] }), () => ({ text: 'Could not.' })] });
  await failing.start();
  const log = JSON.stringify(failing.messages());
  assert.match(log, /disk full/);
  assert.match(log, /nothing unavailable/);
  assert.equal(failing.messages().at(-1)!.text, 'Could not.');
  const dead = custom({ tools: {}, answers: [() => { throw new Error('no connection'); }] });
  await dead.start();
  assert.equal(dead.messages().at(-1)!.text, 'Error: no connection');
  assert.equal(assistantTurn('a::x'), null);
});

test('a second send while a turn runs is ignored, and Stop ends it before the next question', async () => {
  let ran = 0;
  const t = custom({ tools: { edit: () => { ran += 1; stopAssistantTurn('a::x'); return { success: true }; } }, answers: [() => ({ text: '', calls: [{ name: 'edit' }] }), () => ({ text: 'never' })] });
  await Promise.all([t.start(), t.start()]);
  assert.deepEqual([ran, t.asked(), t.messages().at(-1)!.text], [1, 1, 'Stopped.']);
});

test('Undo is refused from another project, leaves the spend ledger alone and is not offered for a turn that changed nothing', async () => {
  let project: any = { shotPrompts: [{ shotId: 's1', shot: 1, description: 'old' }], usageLedger: { entries: 1 } };
  const t = custom({ parts: () => project, tools: { edit: () => { project = { shotPrompts: [{ shotId: 's1', shot: 1, description: 'new' }], usageLedger: { entries: 2 } }; return { success: true }; } },
    answers: [() => ({ text: '', calls: [{ name: 'edit' }] }), () => ({ text: 'Done.' })] });
  await t.start();
  const reply = t.messages().at(-1)!.id!;
  setAssistantHost({ projectId: 'b', tools: {}, parts: () => project, replaceParts: () => assert.fail('another project was written') });
  assert.equal((await undoAssistantTurn(reply)).ok, false);
  assert.equal(canUndoTurn(reply), true);
  let undone: any = null;
  setAssistantHost({ projectId: 'a', tools: {}, parts: () => project, replaceParts: (next) => { undone = next; } });
  assert.equal((await undoAssistantTurn(reply)).ok, true);
  assert.equal(undone.shotPrompts[0].description, 'old');
  assert.equal(undone.usageLedger, undefined);
  const idle = custom({ tools: { look: () => ({ success: true }) }, answers: [() => ({ text: '', calls: [{ name: 'look' }] }), () => ({ text: 'Seen.' })] });
  await idle.start();
  assert.equal(canUndoTurn(idle.messages().at(-1)!.id!), false);
});

test('local CLI agent turns registered via registerAssistantTurnUndo can be undone safely (APP-1289)', async () => {
  const before: any = { shotPrompts: [{ shotId: 's1', shot: 1, description: 'before' }] };
  const after: any = { shotPrompts: [{ shotId: 's1', shot: 1, description: 'after' }] };
  registerAssistantTurnUndo('cli-msg-1', 'proj-cli', [{ before, after }]);
  assert.equal(canUndoTurn('cli-msg-1'), true);
  setAssistantHost({ projectId: 'other-proj', tools: {}, parts: () => after, replaceParts: () => assert.fail('wrong project') });
  assert.equal((await undoAssistantTurn('cli-msg-1')).ok, false);
  let restored: any = null;
  setAssistantHost({ projectId: 'proj-cli', tools: {}, parts: () => after, replaceParts: (next) => { restored = next; } });
  assert.equal((await undoAssistantTurn('cli-msg-1')).ok, true);
  assert.equal(restored.shotPrompts[0].description, 'before');
  assert.equal(canUndoTurn('cli-msg-1'), false);
});
