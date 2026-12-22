import test from 'node:test';
import assert from 'node:assert/strict';

import './clippingTools.ts';
import { registerLiveCommands } from '../liveCommands.ts';
import { createMcpHarness, createTestContext } from '../mcpHarness.ts';

test('AI Clipping tools are published, and the ones that can cost money are marked and need confirm', async () => {
  const { ctx } = createTestContext({});
  const mcp = await createMcpHarness(ctx);
  const calls: unknown[] = [];
  const stop = registerLiveCommands({ 'clipping.action': async (args: Record<string, unknown>) => { calls.push(args); return { result: { started: true } }; } });
  try {
    const byName = new Map(mcp.list().filter((tool) => tool.name.startsWith('clipping_')).map((tool) => [tool.name, tool]));
    for (const name of ['get_state', 'set', 'open_video', 'find_moments', 'search', 'ask', 'add_found', 'set_clip', 'trim_clip', 'set_crop', 'suggest_crop', 'export_approved', 'send_to_timeline', 'stop']) assert.ok(byName.has(`clipping_${name}`), name);
    const paid = [...byName.values()].filter((tool) => /COSTS CREDITS/.test(tool.description)).map((tool) => tool.name).sort();
    assert.deepEqual(paid, ['clipping_ask', 'clipping_find_moments', 'clipping_suggest_crop']);
    assert.match(JSON.stringify(await mcp.call('clipping_find_moments', {})), /confirm/);
    assert.equal(calls.length, 0);
    await mcp.call('clipping_find_moments', { confirm: true });
    await mcp.call('clipping_set_clip', { clipId: 'a', status: 'approved' });
    assert.deepEqual(calls.map((call) => (call as { action: string }).action), ['find_moments', 'set_clip']);
  } finally { stop(); mcp.dispose(); }
});
