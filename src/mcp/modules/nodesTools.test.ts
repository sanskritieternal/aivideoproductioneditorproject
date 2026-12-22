import test from 'node:test';
import assert from 'node:assert/strict';

import './nodesTools.ts';
import { createMcpHarness, createTestContext } from '../mcpHarness.ts';
import { registerLiveCommands } from '../liveCommands.ts';

test('nodes tools: offline graph read, page actions, run marked paid', async () => {
  const graph = { nodes: [{ id: 'prompt-1', type: 'prompt', position: { x: 0, y: 0 }, data: { label: 'Prompt', value: 'neon' } }], edges: [] };
  const { ctx } = createTestContext({ extras: { nodeGraph: graph } });
  const actions: Array<{ action: string; args: unknown }> = [];
  const dispose = registerLiveCommands({
    'nodes.get': () => ({ settings: {}, info: { nodes: graph.nodes } }),
    'nodes.set': () => ({ settings: {} }),
    'nodes.action': (args) => { actions.push({ action: String(args.action), args: args.args }); return { result: { nodeId: 'model-2' }, info: {} }; },
  });
  const mcp = await createMcpHarness(ctx);
  try {
    const byName = new Map(mcp.list().map((tool) => [tool.name, tool]));
    for (const name of ['nodes_get_graph', 'nodes_get_state', 'nodes_set', 'nodes_add_node', 'nodes_update_node', 'nodes_select_node', 'nodes_duplicate_node', 'nodes_delete_node', 'nodes_connect', 'nodes_disconnect', 'nodes_insert_template', 'nodes_auto_layout', 'nodes_use_library_asset', 'nodes_link_shot', 'nodes_send_to_shot', 'nodes_run', 'nodes_plan_from_brief', 'nodes_open_recipe', 'nodes_place_draft', 'nodes_make_recipe', 'nodes_preview_shot_sends', 'nodes_send_to_shots']) {
      assert.ok(byName.has(name), `${name} missing`);
    }
    assert.match(byName.get('nodes_run')!.description, /COSTS CREDITS/);
    assert.match(byName.get('nodes_delete_node')!.description, /DELETES/);
    assert.match(byName.get('nodes_plan_from_brief')!.description, /COSTS CREDITS/);
    assert.match(String((await mcp.call('nodes_plan_from_brief', { brief: 'A clip of a red kite' })).message), /confirm: true/);
    assert.equal(actions.length, 0, 'no paid call without a yes');

    const read = await mcp.call('nodes_get_graph');
    assert.equal(((read.graph as typeof graph).nodes[0]).id, 'prompt-1');
    assert.deepEqual((read.nodeTypes as Record<string, { inputs: string[] }>).blend.inputs, ['base', 'overlay']);

    await mcp.call('nodes_add_node', { type: 'model', selected: 'Flux', params: { aspectRatio: '16:9' } });
    await mcp.call('nodes_connect', { source: 'prompt-1', target: 'model-2' });
    await mcp.call('nodes_run', { confirm: true });
    await mcp.call('nodes_link_shot', { nodeId: 'model-2', shot: 3 });
    await mcp.call('nodes_send_to_shot', { nodeId: 'model-2' });
    assert.deepEqual(actions.map((entry) => entry.action), ['add_node', 'connect', 'run', 'link_shot', 'send_to_shot']);
    assert.deepEqual(actions[3].args, { nodeId: 'model-2', shot: 3 });
    assert.deepEqual(actions[0].args, { type: 'model', selected: 'Flux', params: { aspectRatio: '16:9' } });
  } finally {
    dispose();
    mcp.dispose();
  }
});

test('nodes_get_graph gives model ids with labels for an older graph and lists unknown models', async () => {
  const graph = { nodes: [
    { id: 'model-1', type: 'model', position: { x: 0, y: 0 }, data: { label: 'Model', selected: 'Flux 2 Klein' } },
    { id: 'video-2', type: 'video', position: { x: 0, y: 0 }, data: { label: 'Video', selected: 'Retired Video 9' } },
  ], edges: [] };
  const { ctx } = createTestContext({ extras: { nodeGraph: graph } });
  const mcp = await createMcpHarness(ctx);
  try {
    const read = await mcp.call('nodes_get_graph');
    const nodes = (read.graph as { nodes: Array<{ data: { selected: string; selectedLabel?: string } }> }).nodes;
    assert.equal(nodes[0].data.selected, 'flux-2-klein');
    assert.equal(nodes[0].data.selectedLabel, 'Flux 2 Klein');
    assert.equal(nodes[1].data.selected, 'Retired Video 9');
    assert.deepEqual(read.unknownModels, [{ nodeId: 'video-2', value: 'Retired Video 9' }]);
    assert.equal(graph.nodes[0].data.selected, 'Flux 2 Klein', 'reading does not change the project');
  } finally {
    mcp.dispose();
  }
});
