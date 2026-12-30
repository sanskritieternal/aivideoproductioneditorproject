// Audit WP-41 (F-0113): the chat's tool loop can be stopped, ends by itself and keeps what it did.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runToolLoop, type ToolAnswer } from './assistantToolLoop.ts';
import type { ChatMessage } from '../types';

const message = (role: ChatMessage['role'], text: string, extras?: Partial<ChatMessage>): ChatMessage => ({ role, text, ...extras });
const wants = (...names: string[]): ToolAnswer => ({ text: '', calls: names.map((name) => ({ id: name, name })) });
const run = async (parts: Partial<Parameters<typeof runToolLoop>[0]>) => {
  const seen: ChatMessage[] = [];
  const ran: string[] = [];
  let failure: unknown;
  await runToolLoop({ history: [], ask: async () => wants('a'), execute: async (call) => { ran.push(call.name); return 'ok'; }, message, emit: (entry) => seen.push(entry), stopped: () => false, ...parts }).catch((error) => { failure = error; });
  return { seen, ran, failure };
};

test('a model that keeps calling tools is stopped after the set number of rounds', async () => {
  const { seen, ran } = await run({ maxRounds: 3 });
  assert.equal(ran.length, 3);
  assert.match(seen.at(-1)!.text, /after 3 steps/);
});

test('after Stop nothing more runs, and every call still has an answer', async () => {
  let stop = false;
  const { seen, ran } = await run({ ask: async () => wants('a', 'b'), execute: async () => { stop = true; return 'ok'; }, stopped: () => stop });
  assert.equal(ran.length, 0);
  const answers = seen.find((entry) => entry.role === 'tool')!.toolResponses;
  assert.equal(answers.length, 2);
  assert.match(answers[1].response.result.message, /Not run/);
  assert.equal(seen.at(-1)!.text, 'Stopped.');
});

test('a later failure keeps the record of the tools that ran, and a failing tool gets an answer', async () => {
  let asked = 0;
  const { seen, failure } = await run({ ask: async () => { asked += 1; if (asked > 1) throw new Error('network'); return wants('a'); }, execute: async () => { throw new Error('no key'); } });
  assert.deepEqual(seen.map((entry) => entry.role), ['model', 'tool']);
  assert.equal(seen[1].toolResponses[0].response.result.message, 'no key');
  assert.match(String(failure), /network/);
});
