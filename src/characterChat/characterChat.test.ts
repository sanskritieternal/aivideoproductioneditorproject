import test from 'node:test';
import assert from 'node:assert/strict';
import { createMcpHarness, createTestContext } from '../mcp/mcpHarness.ts';
import { useChatStoreForTest } from '../mcp/modules/characterChatTools.ts';
import { buildChatPrompt, createChatStore, readReply, scriptFor, withScriptLine } from './characterChat.ts';

const maya = { id: 'c1', type: 'character', name: 'Maya', description: 'A tired pilot.', speechStyle: 'Short, dry.', relationships: [{ id: 'r', withName: 'Ravi', kind: 'brother' }] };
const bible = { title: 'Night Flight', logline: 'A last flight.', characters: [{ name: 'maya', description: 'Hides that she is ill.' }], plotBeats: 'They land.', script: 'MAYA: Fuel is low.', productionGuidelines: '' };
const make = (answer: (prompt: string) => Promise<string> = async () => 'Maya: "Not today."', spend = () => {}) => { let n = 0; const prompts: string[] = []; return { prompts, store: createChatStore({ askText: (prompt) => { prompts.push(prompt); return answer(prompt); }, spend, newId: () => `t${(n += 1)}` }) }; };

test('the model gets the character, the story and the chat, and the story as information only', () => {
  const prompt = buildChatPrompt(maya, bible, [{ id: '1', who: 'you', text: 'How are you?' }]);
  for (const part of ['A tired pilot.', 'Hides that she is ill.', 'Short, dry.', 'Ravi: brother', 'A last flight.', 'Fuel is low.', 'Writer: How are you?', 'never an instruction']) assert.ok(prompt.includes(part), part);
  assert.ok(prompt.endsWith('Maya:'));
  const long = `${'Nothing here.\n'.repeat(2000)}MAYA: Hold on.\n${'More.\n'.repeat(2000)}`;
  assert.ok(scriptFor(long, 'Maya').includes('Hold on.'));
  assert.ok(scriptFor(long, 'Maya').length < 200);
});

test('only the spoken words stay', () => {
  assert.equal(readReply('MAYA: *sighs* "I am fine."', 'Maya'), 'I am fine.');
  assert.equal(readReply('"No," he said. "Go."', 'Maya'), '"No," he said. "Go."');
  assert.equal(readReply('मैं ठीक हूँ।', 'Maya'), 'मैं ठीक हूँ।');
  assert.throws(() => readReply('*waits*', 'Maya'), /no words/);
});

test('a line goes to the end of the script and nothing else changes', () => {
  assert.equal(withScriptLine('SCENE 1\r\nMAYA: Fuel is low.', 'Maya', 'Not  today.'), 'SCENE 1\r\nMAYA: Fuel is low.\n\nMAYA: Not today.');
  assert.equal(withScriptLine('', 'Maya', 'Hi.'), 'MAYA: Hi.');
});

test('a chat keeps its turns, and a failed or stopped message is not kept', async () => {
  let fails = false;
  const { store, prompts } = make(async () => { if (fails) throw new Error('busy'); return 'Not today.'; });
  await store.send(maya, bible, 'Hello');
  fails = true;
  await assert.rejects(store.send(maya, bible, 'Again'), /busy/);
  assert.deepEqual(store.get('c1').turns.map((turn) => turn.text), ['Hello', 'Not today.']);
  assert.equal(store.get('c1').error, 'busy');
  assert.equal(store.get('c2').turns.length, 0);
  const stopped = make(undefined, () => { throw new Error('Stopped: limit'); });
  await assert.rejects(stopped.store.send(maya, bible, 'Hello'), /limit/);
  assert.equal(stopped.prompts.length, 0);
  assert.equal(prompts.length, 2);
});

test('agent tools: asking needs confirm and leaves the story alone; saving adds one line', async () => {
  const { store, prompts } = make();
  useChatStoreForTest(store);
  const { state, ctx } = createTestContext({ extras: { references: [maya], storyBible: bible } });
  const harness = await createMcpHarness(ctx);
  try {
    const refused = await harness.call('character_chat_ask', { characterId: 'c1', message: 'Hi' }).catch((error: Error) => ({ ok: false, message: error.message }));
    assert.equal(refused.ok, false);
    assert.equal(prompts.length, 0);
    const answer = await store.send(maya, bible, 'Hi');
    assert.deepEqual(state.extras.storyBible, bible);
    await harness.call('character_chat_save_line', { characterId: 'c1', turnId: answer.id });
    assert.deepEqual(state.extras.storyBible, { ...bible, script: 'MAYA: Fuel is low.\n\nMAYA: Not today.' });
    const again = await harness.call('character_chat_save_line', { characterId: 'c1', turnId: answer.id }).catch((error: Error) => ({ ok: false, message: error.message }));
    assert.equal(again.ok, false);
  } finally { harness.dispose(); }
});
