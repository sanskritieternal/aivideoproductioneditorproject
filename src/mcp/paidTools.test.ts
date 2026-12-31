import test from 'node:test';
import assert from 'node:assert/strict';
import { PAID_PROJECT_TOOLS, gatePaidTool, resetPaidApprovalForTests, setPaidToolApprover } from './paidApproval.ts';
import { PROJECT_AGENT_TOOL_DECLARATIONS } from '../services/projectAgentTools.ts';
import { PHOTO_TOOL_MODULE } from './modules/photoTools.ts';
import { resetSessionSpend, setSpendSettings } from '../services/spendGuard.ts';

test('every project tool that says it spends is behind the approval, and the list names only real tools', () => {
  const names = new Set(PROJECT_AGENT_TOOL_DECLARATIONS.map((tool) => tool.name));
  for (const name of PAID_PROJECT_TOOLS) assert.ok(names.has(name), `${name} is not a tool`);
  for (const tool of PROJECT_AGENT_TOOL_DECLARATIONS) {
    if (/spends (the |provider |Gemini |the user's )?[a-z ]*credits/i.test(tool.description || '')) assert.ok(PAID_PROJECT_TOOLS.has(tool.name || ''), `${tool.name} spends but has no paid mark`);
  }
});

test('the Photo tool that spends on every call is marked paid', () => {
  assert.equal(PHOTO_TOOL_MODULE.tools.find((tool) => tool.name === 'photo_generative_fill')?.cost, 'paid');
});

test('under a money limit, a call with no known price is allowed one at a time', async () => {
  const memory = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v); } } });
  resetSessionSpend();
  try {
    setSpendSettings({ maxCost: 5 });
    const asked: boolean[] = [];
    setPaidToolApprover(async ({ once }) => { asked.push(Boolean(once)); return true; });
    assert.equal((await gatePaidTool('mystery_tool')).approval, 'waiting');
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal((await gatePaidTool('mystery_tool')).ok, true);
    assert.equal((await gatePaidTool('mystery_tool')).approval, 'waiting', 'the yes covered one call');
    assert.deepEqual(asked, [true, true]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original); else delete (globalThis as { localStorage?: unknown }).localStorage;
    resetPaidApprovalForTests();
    resetSessionSpend();
  }
});
