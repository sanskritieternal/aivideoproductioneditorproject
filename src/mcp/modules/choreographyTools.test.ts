import test from 'node:test';
import assert from 'node:assert/strict';

import './choreographyTools.ts';
import { createMcpHarness, createTestContext } from '../mcpHarness.ts';
import { registerLiveCommands } from '../liveCommands.ts';

test('choreography tools reach the page, and none of them costs credits', async () => {
  const { ctx } = createTestContext({});
  const seen: unknown[] = [];
  const dispose = registerLiveCommands({
    'choreography.get': () => ({ settings: {}, info: {} }),
    'choreography.set': () => ({ settings: {} }),
    'choreography.action': (args) => { seen.push([args.action, args.args]); return { result: null, info: {} }; },
  });
  const mcp = await createMcpHarness(ctx);
  try {
    const tools = mcp.list().filter((tool) => tool.name.startsWith('choreography_'));
    assert.ok(tools.length >= 6);
    assert.ok(tools.every((tool) => !/COSTS CREDITS/.test(tool.description)));
    await mcp.call('choreography_send_move', { shotId: 'a', storyboardShot: 2 });
    await mcp.call('choreography_live_cut', { cuts: [{ atSec: 0, shotId: 'a' }], endSec: 3, name: 'x' });
    assert.deepEqual(seen, [['sendMove', { shotId: 'a', storyboardShot: 2 }], ['liveCut', { cuts: [{ atSec: 0, shotId: 'a' }], endSec: 3, name: 'x' }]]);
  } finally { dispose(); mcp.dispose(); }
});
