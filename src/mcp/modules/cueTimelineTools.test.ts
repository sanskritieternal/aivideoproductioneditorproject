import test from 'node:test';
import assert from 'node:assert/strict';

import './cueTimelineTools.ts';
import { createMcpHarness, createTestContext } from '../mcpHarness.ts';
import { registerLiveCommands } from '../liveCommands.ts';

test('cue timeline tools reach the page, and the paid check needs a yes', async () => {
  const { ctx } = createTestContext({});
  const actions: string[] = [];
  const dispose = registerLiveCommands({
    'cueTimeline.get': () => ({ settings: {}, info: {} }),
    'cueTimeline.set': () => ({ settings: {} }),
    'cueTimeline.action': (args) => { actions.push(String(args.action)); return { result: null, info: {} }; },
  });
  const mcp = await createMcpHarness(ctx);
  try {
    assert.match(mcp.list().find((t) => t.name === 'cue_timeline_check_clip')!.description, /COSTS CREDITS/);
    await assert.rejects(async () => { const out = await mcp.call('cue_timeline_check_clip', {}); if (out.ok === false) throw new Error(String(out.error ?? out.message)); });
    assert.deepEqual(actions, []);
    await mcp.call('cue_timeline_check_clip', { confirm: true });
    await mcp.call('cue_timeline_load_video', { url: 'https://example.com/a.mp4' });
    await mcp.call('cue_timeline_set_result', { partId: 'part-1', status: 'missing' });
    await mcp.call('cue_timeline_confirm_times', {});
    await mcp.call('cue_timeline_send_to_requests', {});
    assert.deepEqual(actions, ['checkClip', 'loadVideo', 'setResult', 'confirmTimes', 'sendToRequests']);
  } finally { dispose(); mcp.dispose(); }
});
